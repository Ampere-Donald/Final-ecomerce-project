import { deliveryPrice, priceShipping, Settings } from './moto';
const fare = {
  baseXaf: 500,
  includedMeters: 2000,
  includedSeconds: 600,
  perKmXaf: 75,
  perMinuteXaf: 10,
  roundXaf: 50,
};
const point = { lat: 4, lng: 9 };
const settings: Settings = {
  origin: point,
  maxMeters: 14000,
  maxWeight: 4,
  maxVolume: 40,
  fare,
  zones: [
    {
      id: 'test',
      label: 'Zone test',
      active: true,
      boundary: [
        { lat: 3, lng: 8 },
        { lat: 3, lng: 10 },
        { lat: 5, lng: 10 },
        { lat: 5, lng: 8 },
      ],
      stops: [{ id: 'one', label: 'Carrefour', point, priceXaf: 700 }],
    },
  ],
};
const items = [{ poids: 1, volume: 5, quantite: 2 }];
const dest = {
  kind: 'ADDRESS' as const,
  zoneId: 'test',
  point,
  landmark: 'Porte 3',
};
it.each([
  [1500, 420, 500],
  [2000, 600, 500],
  [2001, 600, 550],
  [4000, 900, 700],
  [5000, 1200, 850],
  [8000, 1800, 1150],
  [12000, 2400, 1550],
])('charges %i m, %i s at %i XAF', (meters, seconds, price) =>
  expect(deliveryPrice(fare, { meters, seconds })).toBe(price),
);
it('uses only the stored stop and never bills a guessed route', async () => {
  const route = jest.fn();
  expect(
    await priceShipping(
      settings,
      { kind: 'STOP', zoneId: 'test', stopId: 'one' },
      items,
      route,
    ),
  ).toMatchObject({ priceXaf: 700 });
  expect(route).not.toHaveBeenCalled();
});
it('uses the route service and refuses unserved locations and unsuitable parcels', async () => {
  const route = jest.fn().mockResolvedValue({ meters: 5000, seconds: 1200 });
  expect(await priceShipping(settings, dest, items, route)).toMatchObject({
    priceXaf: 850,
    meters: 5000,
  });
  await expect(
    priceShipping(
      settings,
      { ...dest, point: { lat: 2, lng: 10 } },
      items,
      route,
    ),
  ).rejects.toThrow();
  await expect(
    priceShipping(settings, dest, [{ ...items[0], poids: null }], route),
  ).rejects.toThrow();
  await expect(
    priceShipping(settings, dest, [...items, ...items, ...items], route),
  ).rejects.toThrow();
  expect(route).toHaveBeenCalledTimes(1);
});
