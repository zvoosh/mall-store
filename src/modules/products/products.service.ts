import {
  Injectable, NotFoundException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../../database/entities/product.entity';
import { ProductImage } from '../../database/entities/product-image.entity';
import { AuditService } from '../audit/audit.service';
import { UploadService } from '../upload/upload.service';
import { AuditAction } from '../../database/entities/audit-log.entity';
import { CreateProductDto, FilterProductsDto, UpdateProductDto } from './dto/product.dto';
import { PaginatedResult } from '../../common/dto/pagination.dto';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const csvParser = require('csv-parser');
import { Readable } from 'stream';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(ProductImage)
    private readonly imageRepo: Repository<ProductImage>,
    private readonly auditService: AuditService,
    private readonly uploadService: UploadService,
  ) {}

  async findAll(filter: FilterProductsDto): Promise<PaginatedResult<Product>> {
    const {
      page = 1, limit = 20, search, storeId, category,
      status, minPrice, maxPrice, sortBy = 'createdAt', sortOrder = 'DESC',
    } = filter;

    const qb = this.productRepo.createQueryBuilder('product')
      .leftJoinAndSelect('product.images', 'images')
      .leftJoinAndSelect('product.store', 'store')
      .where('product.deletedAt IS NULL');

    if (search) {
      qb.andWhere('(product.name ILIKE :search OR product.sku ILIKE :search OR product.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (storeId) qb.andWhere('product.storeId = :storeId', { storeId });
    if (category) qb.andWhere('product.category ILIKE :category', { category: `%${category}%` });
    if (status) qb.andWhere('product.status = :status', { status });
    if (minPrice !== undefined) qb.andWhere('product.price >= :minPrice', { minPrice });
    if (maxPrice !== undefined) qb.andWhere('product.price <= :maxPrice', { maxPrice });

    const validSortFields = ['name', 'price', 'stock', 'createdAt', 'updatedAt'];
    const orderField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
    qb.orderBy(`product.${orderField}`, sortOrder);

    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Product> {
    const product = await this.productRepo.findOne({
      where: { id },
      relations: ['images', 'store'],
    });
    if (!product) throw new NotFoundException(`Product #${id} not found`);
    return product;
  }

  async create(
    dto: CreateProductDto,
    imageFiles?: Express.Multer.File[],
    userId?: string,
  ): Promise<Product> {
    const existing = await this.productRepo.findOne({ where: { sku: dto.sku } });
    if (existing) throw new BadRequestException(`Product with SKU ${dto.sku} already exists`);

    const product = this.productRepo.create(dto);
    const saved = await this.productRepo.save(product);

    if (imageFiles?.length) {
      await this.uploadProductImages(saved.id, imageFiles);
    }

    await this.auditService.log({
      action: AuditAction.CREATE,
      entityType: 'Product',
      entityId: saved.id,
      newValues: dto as any,
      userId,
      storeId: dto.storeId,
      productId: saved.id,
    });

    return this.findOne(saved.id);
  }

  async update(
    id: string,
    dto: UpdateProductDto,
    imageFiles?: Express.Multer.File[],
    userId?: string,
  ): Promise<Product> {
    const product = await this.findOne(id);
    const oldValues = { ...product };

    if (dto.sku && dto.sku !== product.sku) {
      const existing = await this.productRepo.findOne({ where: { sku: dto.sku } });
      if (existing) throw new BadRequestException(`SKU ${dto.sku} already taken`);
    }

    Object.assign(product, dto);
    await this.productRepo.save(product);

    if (imageFiles?.length) {
      await this.uploadProductImages(id, imageFiles);
    }

    await this.auditService.log({
      action: AuditAction.UPDATE,
      entityType: 'Product',
      entityId: id,
      oldValues: oldValues as any,
      newValues: dto as any,
      userId,
      storeId: product.storeId,
      productId: id,
    });

    return this.findOne(id);
  }

  async remove(id: string, userId?: string): Promise<void> {
    const product = await this.findOne(id);

    // Delete cloudinary images
    if (product.images?.length) {
      await this.uploadService.deleteMultipleImages(product.images.map((img) => img.publicId));
    }

    await this.productRepo.softDelete(id);

    await this.auditService.log({
      action: AuditAction.DELETE,
      entityType: 'Product',
      entityId: id,
      oldValues: product as any,
      userId,
      storeId: product.storeId,
      productId: id,
    });
  }

  async deleteImage(productId: string, imageId: string): Promise<void> {
    const image = await this.imageRepo.findOne({ where: { id: imageId, productId } });
    if (!image) throw new NotFoundException('Image not found');
    await this.uploadService.deleteImage(image.publicId);
    await this.imageRepo.remove(image);
  }

  async bulkImportFromCsv(fileBuffer: Buffer, userId?: string): Promise<{ imported: number; errors: string[] }> {
    const errors: string[] = [];
    const products: CreateProductDto[] = [];

    await new Promise<void>((resolve, reject) => {
      const stream = Readable.from(fileBuffer);
      stream.pipe(csvParser())
        .on('data', (row: any) => {
          try {
            if (!row.name || !row.sku || !row.price || !row.storeId) {
              errors.push(`Row with SKU ${row.sku || 'unknown'}: missing required fields`);
              return;
            }
            products.push({
              name: row.name,
              sku: row.sku,
              price: parseFloat(row.price),
              description: row.description,
              category: row.category,
              stock: parseInt(row.stock) || 0,
              storeId: row.storeId,
              status: row.status,
              discountValue: row.discountValue ? parseFloat(row.discountValue) : undefined,
              discountType: row.discountType,
            });
          } catch (e: any) {
            errors.push(`Error parsing row: ${e.message}`);
          }
        })
        .on('end', resolve)
        .on('error', reject);
    });

    let imported = 0;
    for (const dto of products) {
      try {
        const existing = await this.productRepo.findOne({ where: { sku: dto.sku } });
        if (existing) {
          errors.push(`SKU ${dto.sku} already exists, skipped`);
          continue;
        }
        await this.productRepo.save(this.productRepo.create(dto));
        imported++;
      } catch (e: any) {
        errors.push(`Failed to import ${dto.sku}: ${e.message}`);
      }
    }

    return { imported, errors };
  }

  private async uploadProductImages(productId: string, files: Express.Multer.File[]): Promise<void> {
    const existingCount = await this.imageRepo.count({ where: { productId } });

    const uploads = await this.uploadService.uploadMultipleImages(files, 'products');

    const images = uploads.map((upload, idx) =>
      this.imageRepo.create({
        productId,
        url: upload.url,
        publicId: upload.publicId,
        isPrimary: existingCount === 0 && idx === 0,
        sortOrder: existingCount + idx,
      }),
    );

    await this.imageRepo.save(images);
  }
}
