import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Store } from '../../database/entities/store.entity';
import { Product } from '../../database/entities/product.entity';
import { AnalyticsController } from './analytics.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Store, Product])],
  controllers: [AnalyticsController],
})
export class AnalyticsModule {}
