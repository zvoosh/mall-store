import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Response } from 'express';
import { Store, StoreStatus } from '../../database/entities/store.entity';
import { Product, ProductStatus } from '../../database/entities/product.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../database/entities/user.entity';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
@Controller('analytics')
export class AnalyticsController {
  constructor(
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
  ) {}

  @Get('stores')
  @ApiOperation({ summary: 'Store analytics overview' })
  async storeAnalytics() {
    const total = await this.storeRepo.count();
    const active = await this.storeRepo.count({ where: { status: StoreStatus.ACTIVE } });
    const inactive = await this.storeRepo.count({ where: { status: StoreStatus.INACTIVE } });
    const pending = await this.storeRepo.count({ where: { status: StoreStatus.PENDING } });

    const byZone = await this.storeRepo
      .createQueryBuilder('store')
      .select('store.zone', 'zone')
      .addSelect('COUNT(*)', 'count')
      .where('store.zone IS NOT NULL')
      .groupBy('store.zone')
      .getRawMany();

    const totalProducts = await this.productRepo.count();
    const totalStockValue = await this.productRepo
      .createQueryBuilder('product')
      .select('SUM(product.price * product.stock)', 'total')
      .where('product.deletedAt IS NULL')
      .getRawOne();

    return {
      stores: { total, active, inactive, pending, byZone },
      products: {
        total: totalProducts,
        totalStockValue: parseFloat(totalStockValue?.total || '0'),
      },
    };
  }

  @Get('products/top-selling')
  @ApiOperation({ summary: 'Products with lowest stock (top priority to restock)' })
  @ApiQuery({ name: 'limit', required: false })
  async topProducts(@Query('limit') limit = 10) {
    const lowStock = await this.productRepo.find({
      where: { status: ProductStatus.AVAILABLE },
      order: { stock: 'ASC' },
      take: +limit,
      relations: ['store', 'images'],
    });

    const byCategory = await this.productRepo
      .createQueryBuilder('product')
      .select('product.category', 'category')
      .addSelect('COUNT(*)', 'count')
      .addSelect('AVG(product.price)', 'avgPrice')
      .where('product.category IS NOT NULL AND product.deletedAt IS NULL')
      .groupBy('product.category')
      .orderBy('count', 'DESC')
      .getRawMany();

    const mostStocked = await this.productRepo.find({
      where: { status: ProductStatus.AVAILABLE },
      order: { stock: 'DESC' },
      take: +limit,
      relations: ['store'],
    });

    return { lowStock, byCategory, mostStocked };
  }

  @Get('export/stores')
  @ApiOperation({ summary: 'Export stores as CSV' })
  async exportStores(@Res() res: Response) {
    const stores = await this.storeRepo.find();
    const { Parser } = require('json2csv');
    const fields = ['id', 'name', 'status', 'zone', 'row', 'phone', 'email', 'ownerName', 'surfaceArea', 'createdAt'];
    const parser = new Parser({ fields });
    const csv = parser.parse(stores);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=stores.csv');
    res.send(csv);
  }

  @Get('export/products')
  @ApiOperation({ summary: 'Export products as CSV' })
  async exportProducts(@Res() res: Response) {
    const products = await this.productRepo.find({ relations: ['store'] });
    const { Parser } = require('json2csv');
    const data = products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      price: p.price,
      stock: p.stock,
      category: p.category,
      status: p.status,
      storeName: p.store?.name,
      discountValue: p.discountValue,
      discountType: p.discountType,
      createdAt: p.createdAt,
    }));
    const parser = new Parser();
    const csv = parser.parse(data);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=products.csv');
    res.send(csv);
  }
}
