import { Op } from 'sequelize';
import { sequelize } from '../../config.js';
import { User } from '../../models.js';
import { AppError } from '../../common/http.js';
import { phoneDuplicateCandidates } from '../../services/validation.js';

const strippedPhoneColumn = () => sequelize.fn(
  'REPLACE',
  sequelize.fn(
    'REPLACE',
    sequelize.fn(
      'REPLACE',
      sequelize.fn(
        'REPLACE',
        sequelize.fn(
          'REPLACE',
          sequelize.fn('REPLACE', sequelize.col('phone'), ' ', ''),
          '-',
          '',
        ),
        '.',
        '',
      ),
      '(',
      '',
    ),
    ')',
    '',
  ),
  '+',
  '',
);

export async function findUserByPhone(rawPhone, { excludeUserId = null, transaction = undefined, lock = undefined } = {}) {
  const candidates = phoneDuplicateCandidates(rawPhone);
  if (!candidates.length) return null;

  const where = {
    phone: { [Op.not]: null },
    [Op.and]: [sequelize.where(strippedPhoneColumn(), { [Op.in]: candidates })],
  };
  if (excludeUserId != null) {
    where.id = { [Op.ne]: excludeUserId };
  }

  return User.findOne({
    where,
    attributes: ['id', 'phone'],
    transaction,
    lock,
  });
}

export async function assertUniquePhone(rawPhone, options = {}) {
  const existing = await findUserByPhone(rawPhone, options);
  if (existing) {
    throw new AppError('Số điện thoại này đã được sử dụng.', 409);
  }
}
