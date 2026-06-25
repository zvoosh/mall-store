import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from '../../database/entities/store.entity';
import { Product } from '../../database/entities/product.entity';
import { SearchController } from './search.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Store, Product])],
  controllers: [SearchController],
})
export class SearchModule {}
