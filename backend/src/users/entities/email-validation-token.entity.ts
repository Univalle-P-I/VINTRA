import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseToken } from './base-token.entity.js';
import { UserAccount } from './user-account.entity.js';

@Entity({ name: 'email_verification_token' })
@Index('uq_email_verification_token_hash', ['tokenHash'], { unique: true })
export class EmailValidationToken extends BaseToken {
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @ManyToOne(
    () => UserAccount,
    (userAccount) => userAccount.emailValidationTokens,
    { nullable: false },
  )
  @JoinColumn({ name: 'user_account_id' })
  userAccount: UserAccount;

}
