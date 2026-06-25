import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn,
  UpdateDateColumn, OneToMany, DeleteDateColumn,
} from 'typeorm';
import { Product } from './product.entity';
import { AuditLog } from './audit-log.entity';

export enum StoreStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  PENDING = 'pending',
}

@Entity('stores')
export class Store {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  logoUrl: string;

  @Column({ nullable: true })
  logoPublicId: string;

  // Location
  @Column({ nullable: true })
  zone: string;

  @Column({ nullable: true })
  row: string;

  @Column({ nullable: true })
  floorNumber: number;

  // Contact
  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  email: string;

  @Column({ type: 'enum', enum: StoreStatus, default: StoreStatus.PENDING })
  status: StoreStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  surfaceArea: number;

  // Owner info
  @Column({ nullable: true })
  ownerName: string;

  @Column({ nullable: true })
  ownerEmail: string;

  @Column({ nullable: true })
  ownerPhone: string;

  @OneToMany(() => Product, (product) => product.store)
  products: Product[];

  @OneToMany(() => AuditLog, (log) => log.store)
  auditLogs: AuditLog[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @DeleteDateColumn()
  deletedAt: Date;
}
