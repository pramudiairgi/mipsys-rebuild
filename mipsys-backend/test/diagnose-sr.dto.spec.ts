import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DiagnoseSrDto } from '../src/service-requests/dto/diagnose-sr.dto';

async function validateDto(payload: Record<string, unknown>) {
  const dto = plainToInstance(DiagnoseSrDto, payload);
  return validate(dto, { whitelist: true });
}

describe('DiagnoseSrDto', () => {
  it('menolak newStatus CANCEL dari jalur diagnosis teknisi', async () => {
    const errors = await validateDto({ newStatus: 'CANCEL' });
    expect(errors.some((e) => e.property === 'newStatus')).toBe(true);
  });

  it('menolak status di luar daftar (mis. CLOSED)', async () => {
    const errors = await validateDto({ newStatus: 'CLOSED' });
    expect(errors.some((e) => e.property === 'newStatus')).toBe(true);
  });

  it('menerima status diagnosis yang sah', async () => {
    for (const newStatus of ['CHECK', 'WAITING_APPROVE', 'SERVICE', 'DONE']) {
      const errors = await validateDto({ newStatus });
      expect(errors).toHaveLength(0);
    }
  });

  it('memvalidasi daftar part (sparePartId dan quantity minimal 1)', async () => {
    const errors = await validateDto({
      newStatus: 'WAITING_APPROVE',
      parts: [{ sparePartId: 1, quantity: 0 }],
    });
    expect(errors.some((e) => e.property === 'parts')).toBe(true);
  });
});
