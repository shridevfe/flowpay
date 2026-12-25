import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('refund_requests')
export class RefundRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'requester_user_id' })
  requesterUserId: string;

  @Column({ type: 'uuid', name: 'recipient_user_id' })
  recipientUserId: string;

  @Column({ type: 'varchar', name: 'transfer_reference_id', length: 255 })
  transferReferenceId: string;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 80 })
  reason: string;

  @Column({ type: 'varchar', name: 'custom_reason', length: 500, nullable: true })
  customReason: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: 'pending' | 'approved' | 'rejected';

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
