import {
  Injectable, NotFoundException, ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Store } from '../../database/entities/store.entity';
import { AuditService } from '../audit/audit.service';
import { UploadService } from '../upload/upload.service';
import { AuditAction } from '../../database/entities/audit-log.entity';
import { CreateStoreDto, FilterStoresDto, UpdateStoreDto } from './dto/store.dto';
import { PaginatedResult } from '../../common/dto/pagination.dto';

@Injectable()
export class StoresService {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepo: Repository<Store>,
    private readonly auditService: AuditService,
    private readonly uploadService: UploadService,
  ) {}

  async findAll(filter: FilterStoresDto): Promise<PaginatedResult<Store>> {
    const { page = 1, limit = 20, search, status, zone, sortBy = 'createdAt', sortOrder = 'DESC' } = filter;

    const qb = this.storeRepo.createQueryBuilder('store')
      .withDeleted()
      .where('store.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(store.name ILIKE :search OR store.description ILIKE :search OR store.ownerName ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (status) qb.andWhere('store.status = :status', { status });
    if (zone) qb.andWhere('store.zone = :zone', { zone });

    const validSortFields = ['name', 'createdAt', 'updatedAt', 'status', 'surfaceArea'];
    const orderField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
    qb.orderBy(`store.${orderField}`, sortOrder);

    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();

    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Store> {
    const store = await this.storeRepo.findOne({
      where: { id },
      relations: ['products', 'products.images'],
    });
    if (!store) throw new NotFoundException(`Store #${id} not found`);
    return store;
  }

  async create(
    dto: CreateStoreDto,
    logoFile?: Express.Multer.File,
    userId?: string,
  ): Promise<Store> {
    const store = this.storeRepo.create(dto);

    if (logoFile) {
      const uploaded = await this.uploadService.uploadImage(logoFile, 'stores', { width: 400, height: 400 });
      store.logoUrl = uploaded.url;
      store.logoPublicId = uploaded.publicId;
    }

    const saved = await this.storeRepo.save(store);

    await this.auditService.log({
      action: AuditAction.CREATE,
      entityType: 'Store',
      entityId: saved.id,
      newValues: dto as any,
      userId,
      storeId: saved.id,
    });

    return saved;
  }

  async update(
    id: string,
    dto: UpdateStoreDto,
    logoFile?: Express.Multer.File,
    userId?: string,
  ): Promise<Store> {
    const store = await this.findOne(id);
    const oldValues = { ...store };

    if (logoFile) {
      if (store.logoPublicId) {
        await this.uploadService.deleteImage(store.logoPublicId);
      }
      const uploaded = await this.uploadService.uploadImage(logoFile, 'stores', { width: 400, height: 400 });
      store.logoUrl = uploaded.url;
      store.logoPublicId = uploaded.publicId;
    }

    Object.assign(store, dto);
    const updated = await this.storeRepo.save(store);

    await this.auditService.log({
      action: AuditAction.UPDATE,
      entityType: 'Store',
      entityId: id,
      oldValues: oldValues as any,
      newValues: dto as any,
      userId,
      storeId: id,
    });

    return updated;
  }

  async remove(id: string, userId?: string): Promise<void> {
    const store = await this.findOne(id);
    await this.storeRepo.softDelete(id);

    await this.auditService.log({
      action: AuditAction.DELETE,
      entityType: 'Store',
      entityId: id,
      oldValues: store as any,
      userId,
      storeId: id,
    });
  }

  async getStoreProducts(storeId: string, page = 1, limit = 20) {
    const store = await this.storeRepo.findOne({
      where: { id: storeId },
      relations: ['products', 'products.images'],
    });
    if (!store) throw new NotFoundException(`Store #${storeId} not found`);
    return store.products;
  }
}
