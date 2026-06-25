import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditAction } from '../../database/entities/audit-log.entity';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async log(params: {
    action: AuditAction;
    entityType: string;
    entityId?: string;
    oldValues?: Record<string, any>;
    newValues?: Record<string, any>;
    userId?: string;
    storeId?: string;
    productId?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    const log = this.auditRepo.create(params);
    await this.auditRepo.save(log);
  }

  async findAll(query: {
    entityType?: string;
    entityId?: string;
    userId?: string;
    storeId?: string;
    page?: number;
    limit?: number;
  }) {
    const { entityType, entityId, userId, storeId, page = 1, limit = 20 } = query;

    const qb = this.auditRepo
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .orderBy('log.createdAt', 'DESC');

    if (entityType) qb.andWhere('log.entityType = :entityType', { entityType });
    if (entityId) qb.andWhere('log.entityId = :entityId', { entityId });
    if (userId) qb.andWhere('log.userId = :userId', { userId });
    if (storeId) qb.andWhere('log.storeId = :storeId', { storeId });

    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
