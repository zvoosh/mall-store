import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Store } from '../../database/entities/store.entity';
import { Product } from '../../database/entities/product.entity';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('search')
export class SearchController {
  constructor(
    @InjectRepository(Store) private readonly storeRepo: Repository<Store>,
    @InjectRepository(Product) private readonly productRepo: Repository<Product>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Global search across stores and products' })
  @ApiQuery({ name: 'q', required: true })
  @ApiQuery({ name: 'type', required: false, enum: ['stores', 'products', 'all'] })
  async search(@Query('q') q: string, @Query('type') type = 'all') {
    if (!q || q.length < 2) return { stores: [], products: [] };

    const results: any = {};

    if (type === 'all' || type === 'stores') {
      results.stores = await this.storeRepo
        .createQueryBuilder('store')
        .where('store.deletedAt IS NULL')
        .andWhere(
          '(store.name ILIKE :q OR store.description ILIKE :q OR store.ownerName ILIKE :q)',
          { q: `%${q}%` },
        )
        .take(20)
        .getMany();
    }

    if (type === 'all' || type === 'products') {
      results.products = await this.productRepo
        .createQueryBuilder('product')
        .leftJoinAndSelect('product.images', 'images')
        .leftJoinAndSelect('product.store', 'store')
        .where('product.deletedAt IS NULL')
        .andWhere(
          '(product.name ILIKE :q OR product.sku ILIKE :q OR product.category ILIKE :q OR product.description ILIKE :q)',
          { q: `%${q}%` },
        )
        .take(20)
        .getMany();
    }

    return results;
  }
}
