import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../../database/entities/product.entity';
import { ProductImage } from '../../database/entities/product-image.entity';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { BulkImportController } from './bulk-import.controller';
import { AuditModule } from '../audit/audit.module';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [TypeOrmModule.forFeature([Product, ProductImage]), AuditModule, UploadModule],
  providers: [ProductsService],
  controllers: [ProductsController, BulkImportController],
  exports: [ProductsService],
})
export class ProductsModule {}
