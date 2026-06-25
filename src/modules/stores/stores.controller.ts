import {
  Controller, Get, Post, Patch, Delete, Param, Body, Query,
  UseGuards, UseInterceptors, UploadedFile, ParseUUIDPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags,
} from '@nestjs/swagger';
import { StoresService } from './stores.service';
import { CreateStoreDto, FilterStoresDto, UpdateStoreDto } from './dto/store.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../database/entities/user.entity';

@ApiTags('Stores')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Get()
  @ApiOperation({ summary: 'List all stores with pagination and filters' })
  findAll(@Query() filter: FilterStoresDto) {
    return this.storesService.findAll(filter);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get store details with all products' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.storesService.findOne(id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @UseInterceptors(FileInterceptor('logo'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Create new store with optional logo upload' })
  create(
    @Body() dto: CreateStoreDto,
    @UploadedFile() logo: Express.Multer.File,
    @CurrentUser() user: any,
  ) {
    return this.storesService.create(dto, logo, user?.id);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.STORE_MANAGER)
  @UseInterceptors(FileInterceptor('logo'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Update store info and/or logo' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStoreDto,
    @UploadedFile() logo: Express.Multer.File,
    @CurrentUser() user: any,
  ) {
    return this.storesService.update(id, dto, logo, user?.id);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Soft delete a store' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.storesService.remove(id, user?.id);
  }

  @Get(':storeId/products')
  @ApiOperation({ summary: 'Get all products for a specific store' })
  getStoreProducts(@Param('storeId', ParseUUIDPipe) storeId: string) {
    return this.storesService.getStoreProducts(storeId);
  }
}
