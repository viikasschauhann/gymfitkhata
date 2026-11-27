import { describe, expect, it } from 'vitest';
import { createMemberSchema, updateMemberSchema } from './members.schemas.js';
import { phoneSearchDigits, toIndianMobile } from './phone.js';

describe('toIndianMobile', () => {
  it('stores every common way of writing the same number as +91-XXXXXXXXXX', () => {
    for (const input of ['9922545467', '99225 45467', '09922545467', '919922545467', '+91 99225-45467', '+91-9922545467', '+91 (99225) 45467']) {
      expect(toIndianMobile(input)).toBe('+91-9922545467');
    }
  });

  it('rejects numbers that are not 10-digit Indian mobiles', () => {
    for (const input of ['', '992254546', '99225454671', '5922545467', '0000000001', '+1 9922545467', '+9922545467', '99225abc67', '+91-99225454']) {
      expect(toIndianMobile(input)).toBeNull();
    }
  });
});

describe('phoneSearchDigits', () => {
  it('reduces a formatted search to the local digits', () => {
    expect(phoneSearchDigits('+91 99225')).toBe('99225');
    expect(phoneSearchDigits('99225 45467')).toBe('9922545467');
    expect(phoneSearchDigits('09922545467')).toBe('9922545467');
    expect(phoneSearchDigits('919922545467')).toBe('9922545467');
    expect(phoneSearchDigits('Asha')).toBe('');
  });
});

describe('member schemas', () => {
  it('normalizes the phone before it reaches the database', () => {
    expect(createMemberSchema.parse({ fullName: ' Test Member ', phone: '99225 45467' })).toEqual({ fullName: 'Test Member', phone: '+91-9922545467' });
  });

  it('reports a field-specific message for an invalid phone', () => {
    const result = createMemberSchema.safeParse({ fullName: 'Test Member', phone: '12345' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['phone']);
    expect(result.error?.issues[0]?.message).toBe('Enter a valid 10-digit Indian mobile number');
  });

  it('requires at least one field when updating', () => {
    expect(updateMemberSchema.safeParse({}).success).toBe(false);
    expect(updateMemberSchema.parse({ notes: null })).toEqual({ notes: null });
  });
});
