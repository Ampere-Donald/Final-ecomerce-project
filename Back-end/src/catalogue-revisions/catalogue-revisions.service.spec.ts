import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { CatalogueMutationDto } from './catalogue-revisions.dto';
import { CatalogueRevisionsService } from './catalogue-revisions.service';

describe('Catalogue revision: transformed partial changes', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const service = new CatalogueRevisionsService({} as any);
  const filter = (subject: string, changes: Record<string, unknown>) =>
    (service as any).onlySubject(subject, changes);
  async function payload(sujet: string, changements: Record<string, unknown>) {
    return (await pipe.transform(
      {
        operationId: '123e4567-e89b-42d3-a456-426614174000',
        action: 'VALIDER',
        sujet,
        prixRevision: 1,
        classementRevision: 1,
        commercialRevision: 1,
        identificationRevision: 1,
        photoRevision: 1,
        changements,
      },
      { type: 'body', metatype: CatalogueMutationDto },
    )) as CatalogueMutationDto;
  }

  const cases: [string, Record<string, unknown>][] = [
    ['PRIX', { prixDetail: 1500 }],
    ['IDENTIFICATION', { nomProduit: 'Condensateur corrigé' }],
    ['PHOTO', { imageUrl: 'https://example.com/photo.jpg' }],
    ['CLASSEMENT', { sousCategorieId: null }],
    ['ARCHIVAGE', {}],
  ];
  it.each(cases)('allows only the supplied fields for %s', async (subject, changes) => {
    const dto = await payload(subject, changes);
    expect(filter(dto.sujet, dto.changements! as unknown as Record<string, unknown>))
      .toEqual(changes);
  });

  it('still rejects a supplied field outside the selected subject, including null', async () => {
    const dto = await payload('IDENTIFICATION', { prixDetail: null });
    expect(() => filter(dto.sujet, dto.changements! as unknown as Record<string, unknown>))
      .toThrow(BadRequestException);
  });
});
