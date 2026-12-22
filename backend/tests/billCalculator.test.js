import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBillTotals,
  buildOrderTaxSnapshot,
  validateTaxSettings,
} from '../src/utils/billCalculator.js';

describe('Shared Bill Calculator (Taxes & Service Charges)', () => {
  it('follows canonical order: subtotal -> discount -> service charge (%) -> GST -> grand total', () => {
    const totals = calculateBillTotals({
      items: [{ originalPrice: 500, sellingPrice: 500, quantity: 2 }], // 1000
      billDiscount: { type: 'flat', value: 100 }, // 900 after discount
      settings: {
        gstEnabled: true,
        gstPercentage: 5,
        serviceChargeEnabled: true,
        serviceChargeType: 'percentage',
        serviceChargeValue: 10, // 10% of 900 = 90
      },
    });

    // afterDiscount = 900, serviceCharge = 90, taxable = 990, GST 5% of 990 = 49.50, grandTotal = 1039.50
    assert.equal(totals.subtotal, 1000);
    assert.equal(totals.discount, 100);
    assert.equal(totals.serviceChargeAmount, 90);
    assert.equal(totals.gstAmount, 49.5);
    assert.equal(totals.grandTotal, 1039.5);
  });

  it('handles GST OFF with service charge ON', () => {
    const totals = calculateBillTotals({
      items: [{ originalPrice: 400, sellingPrice: 400, quantity: 1 }],
      settings: {
        gstEnabled: false,
        gstPercentage: 18,
        serviceChargeEnabled: true,
        serviceChargeType: 'percentage',
        serviceChargeValue: 10,
      },
    });

    assert.equal(totals.gstEnabled, false);
    assert.equal(totals.gstPercentage, 0);
    assert.equal(totals.gstAmount, 0);
    assert.equal(totals.serviceChargeAmount, 40);
    assert.equal(totals.grandTotal, 440);
  });

  it('preserves GST 0% instead of falling back to 5%', () => {
    const totals = calculateBillTotals({
      items: [{ originalPrice: 500, sellingPrice: 500, quantity: 1 }],
      settings: {
        gstEnabled: true,
        gstPercentage: 0,
        serviceChargeEnabled: false,
      },
    });

    assert.equal(totals.gstEnabled, true);
    assert.equal(totals.gstPercentage, 0);
    assert.equal(totals.gstAmount, 0);
    assert.equal(totals.grandTotal, 500);
  });

  it('handles fixed (flat) service charge and GST ON', () => {
    const totals = calculateBillTotals({
      items: [{ originalPrice: 500, sellingPrice: 500, quantity: 1 }],
      settings: {
        gstEnabled: true,
        gstPercentage: 5,
        serviceChargeEnabled: true,
        serviceChargeType: 'flat',
        serviceChargeValue: 40,
      },
    });

    // afterDiscount = 500, SC = 40, taxable = 540, GST 5% = 27, grandTotal = 567
    assert.equal(totals.serviceChargeType, 'flat');
    assert.equal(totals.serviceChargeValue, 40);
    assert.equal(totals.serviceChargeAmount, 40);
    assert.equal(totals.gstAmount, 27);
    assert.equal(totals.grandTotal, 567);
  });

  it('handles Service Charge OFF with GST ON and item discounts', () => {
    const totals = calculateBillTotals({
      items: [
        { originalPrice: 300, sellingPrice: 250, quantity: 2 }, // sub 600, item disc 100
      ],
      settings: {
        gstEnabled: true,
        gstPercentage: 12,
        serviceChargeEnabled: false,
        serviceChargeType: 'percentage',
        serviceChargeValue: 15,
      },
    });

    assert.equal(totals.subtotal, 600);
    assert.equal(totals.discount, 100);
    assert.equal(totals.serviceChargeAmount, 0);
    assert.equal(totals.gstAmount, 60); // 12% of 500
    assert.equal(totals.grandTotal, 560);
  });

  it('builds complete immutable order snapshot preserving all required fields', () => {
    const totals = calculateBillTotals({
      items: [{ originalPrice: 200, sellingPrice: 200, quantity: 2 }],
      settings: {
        gstEnabled: true,
        gstPercentage: 5,
        serviceChargeEnabled: true,
        serviceChargeType: 'percentage',
        serviceChargeValue: 5,
      },
    });

    const snapshot = buildOrderTaxSnapshot(totals);
    assert.deepEqual(snapshot, {
      subtotal: 400,
      discount: 0,
      tax: 21,
      gstEnabled: true,
      gstPercentage: 5,
      gstAmount: 21,
      serviceCharge: 20,
      serviceChargeEnabled: true,
      serviceChargeType: 'percentage',
      serviceChargeValue: 5,
      serviceChargeAmount: 20,
      grandTotal: 441,
    });
  });

  it('validates GST (0-100%), Service Charge % (0-100%), and flat (>= 0)', () => {
    assert.doesNotThrow(() =>
      validateTaxSettings({
        gstEnabled: true,
        gstPercentage: 0,
        serviceChargeEnabled: true,
        serviceChargeType: 'percentage',
        serviceChargeValue: 100,
      })
    );
    assert.doesNotThrow(() =>
      validateTaxSettings({
        gstPercentage: 100,
        serviceChargeType: 'flat',
        serviceChargeValue: 0,
      })
    );
    assert.doesNotThrow(() =>
      validateTaxSettings({
        serviceChargeType: 'flat',
        serviceChargeValue: 250,
      })
    );

    assert.throws(() => validateTaxSettings({ gstPercentage: -1 }), /0 and 100/);
    assert.throws(() => validateTaxSettings({ gstPercentage: 101 }), /0 and 100/);
    assert.throws(() => validateTaxSettings({ gstPercentage: '' }), /0 and 100/);
    assert.throws(
      () => validateTaxSettings({ serviceChargeType: 'percentage', serviceChargeValue: 101 }),
      /100%/
    );
    assert.throws(
      () => validateTaxSettings({ serviceChargeType: 'flat', serviceChargeValue: -5 }),
      /negative/
    );
    assert.throws(
      () => validateTaxSettings({ serviceChargeType: 'invalid', serviceChargeValue: 10 }),
      /percentage or flat/
    );
  });

  it('keeps historical snapshot unaffected when settings change later', () => {
    const oldSettings = {
      gstEnabled: true,
      gstPercentage: 5,
      serviceChargeEnabled: false,
      serviceChargeType: 'percentage',
      serviceChargeValue: 0,
    };
    const historicalSnapshot = buildOrderTaxSnapshot(
      calculateBillTotals({
        items: [{ originalPrice: 500, sellingPrice: 500, quantity: 1 }],
        settings: oldSettings,
      })
    );

    const newSettings = {
      gstEnabled: true,
      gstPercentage: 18,
      serviceChargeEnabled: true,
      serviceChargeType: 'flat',
      serviceChargeValue: 50,
    };
    const newSnapshot = buildOrderTaxSnapshot(
      calculateBillTotals({
        items: [{ originalPrice: 500, sellingPrice: 500, quantity: 1 }],
        settings: newSettings,
      })
    );

    assert.equal(historicalSnapshot.gstPercentage, 5);
    assert.equal(historicalSnapshot.serviceChargeAmount, 0);
    assert.equal(historicalSnapshot.grandTotal, 525);

    assert.equal(newSnapshot.gstPercentage, 18);
    assert.equal(newSnapshot.serviceChargeAmount, 50);
    assert.equal(newSnapshot.grandTotal, 649); // 500 + 50 = 550, +18% GST (99) = 649
  });
});
