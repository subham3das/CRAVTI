import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistance,
  validateRestaurantGeofence,
  getAcceptableAccuracy,
  GPS_TOLERANCE_METERS,
} from '../src/utils/geofence.js';
import { getAcceptableAccuracy as getFrontendAcceptableAccuracy } from '../../frontend/src/apps/customer/utils/geofenceAccuracy.js';

describe('Geofence Haversine Distance & Validation', () => {
  it('returns less than 1 meter (and fails if > 5 m) for nearly identical coordinates', () => {
    const distance = calculateDistance(27.482848, 94.917108, 27.482850, 94.917110);
    assert.ok(
      distance <= 5,
      `Expected distance <= 5 meters, got ${distance} meters`
    );
    assert.ok(
      distance < 1,
      `Expected distance < 1 meter, got ${distance} meters`
    );
  });

  it('returns about 1110 meters for +0.01 degree latitude offset', () => {
    const distance = calculateDistance(27.482848, 94.917108, 27.492848, 94.917108);
    assert.ok(
      distance >= 1105 && distance <= 1120,
      `Expected distance ~1110 meters (1105-1120), got ${distance} meters`
    );
  });

  it('never exceeds 20 meters when lat and lng differ by less than 0.00005 degrees', () => {
    const baseLat = 27.482848;
    const baseLng = 94.917108;
    const deltas = [-0.000049, -0.000025, 0, 0.000025, 0.000049];

    for (const dLat of deltas) {
      for (const dLng of deltas) {
        const distance = calculateDistance(
          baseLat,
          baseLng,
          baseLat + dLat,
          baseLng + dLng
        );
        assert.ok(
          distance <= 20,
          `Expected <= 20 m for delta (${dLat}, ${dLng}), got ${distance} m`
        );
      }
    }
  });

  it('coerces string coordinates cleanly with Number()', () => {
    const numericDist = calculateDistance(27.482848, 94.917108, 27.482850, 94.917110);
    const stringDist = calculateDistance('27.482848', '94.917108', '27.482850', '94.917110');
    assert.equal(stringDist, numericDist);
  });

  it('validateRestaurantGeofence allows inside coords and rejects far coords with unchanged 10m tolerance', () => {
    assert.equal(GPS_TOLERANCE_METERS, 10);

    const restaurant = {
      _id: '6ae5a8b5ec4bfbec9a3e097e',
      restaurantName: 'Spice Garden Bistro',
      geofence: {
        enabled: true,
        latitude: 27.482848,
        longitude: 94.917108,
        radius: 50,
      },
    };

    const inside = validateRestaurantGeofence(restaurant, 27.482850, 94.917110, 15);
    assert.equal(inside.allowed, true);
    assert.ok(inside.distance < 1, `Expected rounded distance 0, got ${inside.distance}`);
    assert.equal(inside.radius, 50);

    const outside = validateRestaurantGeofence(restaurant, 27.492848, 94.917108, 15);
    assert.equal(outside.allowed, false);
    assert.equal(outside.code, 'OUTSIDE_GEOFENCE');
    assert.equal(outside.distance, 1112);
    assert.equal(outside.radius, 50);
    assert.equal(outside.acceptableAccuracy, 50);
  });

  it('computes identical dynamic acceptableAccuracy = clamp(radius, 50, 100) on backend and frontend', () => {
    const cases = [
      [30, 50],
      [50, 50],
      [80, 80],
      [100, 100],
      [150, 100],
      [300, 100],
    ];

    for (const [radius, expected] of cases) {
      assert.equal(getAcceptableAccuracy(radius), expected);
      assert.equal(getFrontendAcceptableAccuracy(radius), expected);
    }
  });
});
