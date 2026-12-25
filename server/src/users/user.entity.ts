import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 120 })
  name: string;

  @Column({ length: 255, unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column({ type: 'varchar', name: 'phone_number', length: 30, nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'varchar', length: 20, default: 'User' })
  role: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
