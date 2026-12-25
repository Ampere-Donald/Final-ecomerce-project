import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AdminAuthService } from './admin-auth.service';

jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

const compareMock = bcrypt.compare as unknown as jest.Mock<
  Promise<boolean>,
  [string | Buffer, string]
>;
const hashMock = bcrypt.hash as jest.MockedFunction<typeof bcrypt.hash>;

describe('AdminAuthService login security', () => {
  let db: any;
  let service: AdminAuthService;
  let admin: any;

  beforeEach(() => {
    admin = {
      id: 'admin-1',
      username: 'caissier',
      email: null,
      nom: 'Caissier',
      role: 'CAISSIER',
      isActive: true,
      motDePasse: 'password-hash',
      pinCode: 'pin-hash',
      failedLoginAttempts: 0,
      lockedUntil: null,
      sessionVersion: 0,
      peutVendreSousDemiGros: false,
      photoUrl: null,
      lastLoginAt: null,
      mustChangeCredential: true,
    };
    db = {
      adminUser: {
        findFirst: jest.fn().mockResolvedValue(admin),
        findUnique: jest.fn().mockResolvedValue(admin),
        update: jest.fn().mockResolvedValue(admin),
      },
    };
    service = new AdminAuthService(
      db,
      { sign: jest.fn().mockReturnValue('jwt') } as any,
      { create: jest.fn() } as any,
      { log: jest.fn().mockResolvedValue(undefined) } as any,
    );
  });

  afterEach(() => jest.clearAllMocks());

  it('enregistre une tentative echouee sans exposer la cause', async () => {
    compareMock.mockResolvedValue(false);

    await expect(service.loginWithPassword('caissier', 'incorrect')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(db.adminUser.update).toHaveBeenCalledWith({
      where: { id: admin.id },
      data: { failedLoginAttempts: 1, lockedUntil: null },
    });
  });

  it('verrouille le compte quinze minutes au cinquieme echec', async () => {
    admin.failedLoginAttempts = 4;
    compareMock.mockResolvedValue(false);

    await expect(service.loginWithPin('caissier', '0000')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    const update = db.adminUser.update.mock.calls[0][0];
    expect(update.data.failedLoginAttempts).toBe(5);
    expect(update.data.lockedUntil).toBeInstanceOf(Date);
    expect(update.data.lockedUntil.getTime()).toBeGreaterThan(Date.now() + 14 * 60 * 1000);
  });

  it('refuse un compte encore verrouille avant de comparer le secret', async () => {
    admin.lockedUntil = new Date(Date.now() + 60_000);
    await expect(service.loginWithPassword('caissier', 'correct')).rejects.toThrow(
      'Trop de tentatives',
    );
    expect(compareMock).not.toHaveBeenCalled();
  });

  it('reinitialise le verrouillage apres une connexion valide', async () => {
    admin.failedLoginAttempts = 2;
    compareMock.mockResolvedValue(true);

    await expect(service.loginWithPassword('caissier', 'correct')).resolves.toMatchObject({
      access_token: 'jwt',
    });
    expect(db.adminUser.update).toHaveBeenCalledWith({
      where: { id: admin.id },
      data: expect.objectContaining({ failedLoginAttempts: 0, lockedUntil: null }),
    });
  });

  it('inclut la version de session dans le JWT', async () => {
    admin.sessionVersion = 7;
    compareMock.mockResolvedValue(true);
    await service.loginWithPassword('caissier', 'correct');
    expect((service as any).jwt.sign).toHaveBeenCalledWith(
      expect.objectContaining({ sessionVersion: 7 }),
      expect.any(Object),
    );
  });

  it('revoque toutes les sessions en incrementant leur version', async () => {
    await service.revokeSessions(admin.id);
    expect(db.adminUser.update).toHaveBeenCalledWith({
      where: { id: admin.id },
      data: { sessionVersion: { increment: 1 } },
    });
  });

  it('demande le mot de passe avant le changement du PIN après un reset', async () => {
    db.adminUser.findUnique.mockResolvedValue({ ...admin, passwordResetPending: true });
    await expect(service.changePin(admin.id, '0000', '4827')).rejects.toThrow('nouveau mot de passe');
    expect(db.adminUser.update).not.toHaveBeenCalled();
  });

  it('remplace le PIN temporaire et leve le blocage de premiere connexion', async () => {
    compareMock.mockResolvedValue(true);
    hashMock.mockResolvedValue('new-pin-hash' as never);
    db.adminUser.update.mockResolvedValue({
      ...admin,
      pinCode: 'new-pin-hash',
      mustChangeCredential: false,
      sessionVersion: 1,
    });

    const result = await service.changePin(admin.id, '0000', '4827');

    expect(db.adminUser.update).toHaveBeenCalledWith({
      where: { id: admin.id },
      data: {
        pinCode: 'new-pin-hash',
        mustChangeCredential: false,
        sessionVersion: { increment: 1 },
      },
    });
    expect(result).toMatchObject({ access_token: 'jwt', message: 'PIN modifie avec succes' });
  });
  it('reinitialise le PIN du caissier sans changer son compte ni son mot de passe', async () => {
    admin.passwordResetPending = true;
    admin.failedLoginAttempts = 5;
    admin.lockedUntil = new Date(Date.now() + 60_000);
    db.$transaction = jest.fn().mockImplementation(async (fn: any) => fn(db));
    hashMock.mockResolvedValue('replacement-pin-hash' as never);
    db.adminUser.update.mockResolvedValue({
      ...admin, pinCode: 'replacement-pin-hash', passwordResetPending: false,
      mustChangeCredential: true, failedLoginAttempts: 0, lockedUntil: null,
    });
    const result = await service.updateAdmin(admin.id, { pin: '048273', mustChangeCredential: true }, { id: 'super-admin', nom: 'Admin' } as any);
    expect(hashMock).toHaveBeenCalledWith('048273', 10);
    expect(db.adminUser.update).toHaveBeenCalledWith({
      where: { id: admin.id },
      data: {
        pinCode: 'replacement-pin-hash', passwordResetPending: false,
        mustChangeCredential: true, failedLoginAttempts: 0, lockedUntil: null,
        sessionVersion: { increment: 1 },
      },
    });
    expect(result).toMatchObject({ id: admin.id, username: admin.username, role: 'CAISSIER', mustChangeCredential: true });
    expect(result).not.toHaveProperty('pinCode');
    expect(result).not.toHaveProperty('motDePasse');
  });

  it('refuse de reinitialiser le PIN pour un role non autorise', async () => {
    admin.role = 'ADMIN';
    await expect(service.updateAdmin(admin.id, { pin: '048273' }, { id: 'super-admin', nom: 'Admin' } as any)).rejects.toThrow('PIN est reserve');
    expect(db.adminUser.update).not.toHaveBeenCalled();
    expect(hashMock).not.toHaveBeenCalled();
  });

  it('lets only the owner toggle a cashier catalogue permission without changing their role', async () => {
    const owner = { id: 'owner', nom: 'Propriétaire', role: 'SUPER_ADMIN' };
    const update = jest.fn().mockImplementation(async ({ data }) => ({ ...admin, ...data }));
    db.$transaction = (fn: any) => fn({ adminUser: { update } });
    for (const value of [true, false]) {
      const result = await service.updateAdmin(admin.id, { peutCorrigerCatalogueDirectement: value }, owner);
      expect(result).toMatchObject({ role: 'CAISSIER', peutCorrigerCatalogueDirectement: value });
      expect(update).toHaveBeenLastCalledWith({ where: { id: admin.id, role: 'CAISSIER' }, data: { peutCorrigerCatalogueDirectement: value } });
    }
    await expect(service.updateAdmin(admin.id, { peutCorrigerCatalogueDirectement: true }, { ...owner, role: 'ADMIN' })).rejects.toThrow('super administrateur');
    await expect(service.updateAdmin(admin.id, { peutCorrigerCatalogueDirectement: true, role: 'ADMIN' }, owner)).rejects.toThrow('séparément');
    db.adminUser.findUnique.mockResolvedValue({ ...admin, role: 'VENDEUR' });
    await expect(service.updateAdmin(admin.id, { peutCorrigerCatalogueDirectement: true }, owner)).rejects.toThrow('compte caissier');
    expect(update).toHaveBeenCalledTimes(2);
  });

});
