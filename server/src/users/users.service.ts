import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto.js';
import { User } from './user.entity.js';
import { WalletsService } from '../wallets/wallets.service.js';
import { LoginUserDto } from './dto/login-user.dto.js';
import { JwtService } from '@nestjs/jwt';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly walletsService: WalletsService,
    private readonly jwtService: JwtService,
  ) {}

  async findAll(): Promise<Omit<User, 'password'>[]> {
    const users = await this.usersRepository.find({
      order: { createdAt: 'DESC' },
    });

    return users.map(({ password: _password, ...user }) => user);
  }

  async create(createUserDto: CreateUserDto): Promise<Omit<User, 'password'>> {
    const existingUser = await this.usersRepository.findOne({
      where: { email: createUserDto.email },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists');
    }

    const user = this.usersRepository.create({
      name: createUserDto.name,
      email: createUserDto.email,
      password: await bcrypt.hash(createUserDto.password, 12),
      phoneNumber: createUserDto.phoneNumber ?? null,
    });

    const savedUser = await this.usersRepository.save(user);
    await this.walletsService.createForUser(savedUser.id);
    const { password: _password, ...result } = savedUser;
    return result;
  }

  async login(loginUserDto: LoginUserDto): Promise<{
    accessToken: string;
    refreshToken: string;
    user: Omit<User, 'password'>;
  }> {
    const user = await this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: loginUserDto.email })
      .getOne();

    if (!user || !(await bcrypt.compare(loginUserDto.password, user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const { password: _password, ...result } = user;
    const payload = { sub: user.id, email: user.email, role: user.role };

    return {
      accessToken: await this.jwtService.signAsync(payload, { expiresIn: '15m' }),
      refreshToken: await this.jwtService.signAsync(payload, { expiresIn: '7d' }),
      user: result,
    };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string }> {
    try {
      const payload = await this.jwtService.verifyAsync(refreshToken);
      return {
        accessToken: await this.jwtService.signAsync(
          { sub: payload.sub, email: payload.email, role: payload.role },
          { expiresIn: '15m' },
        ),
      };
    } catch {
      throw new UnauthorizedException('Refresh session expired');
    }
  }

  async findById(userId: string): Promise<Omit<User, 'password'>> {
    const user = await this.usersRepository.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Session expired');
    const { password: _password, ...result } = user;
    return result;
  }

  async verifyAccessToken(accessToken: string): Promise<{ sub: string }> {
    return this.jwtService.verifyAsync(accessToken);
  }

  async forgotPassword(
    forgotPasswordDto: ForgotPasswordDto,
  ): Promise<{ message: string; resetToken?: string }> {
    const user = await this.usersRepository.findOne({
      where: { email: forgotPasswordDto.email },
    });

    if (!user) {
      return { message: 'If the email exists, a password reset link will be sent' };
    }

    const resetToken = await this.jwtService.signAsync(
      { sub: user.id, purpose: 'password-reset' },
      { expiresIn: '15m' },
    );

    if (process.env.NODE_ENV !== 'production') {
      return {
        message: 'Password reset token created',
        resetToken,
      };
    }

    return { message: 'If the email exists, a password reset link will be sent' };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<{ message: string }> {
    try {
      const payload = await this.jwtService.verifyAsync(resetPasswordDto.token);
      if (payload.purpose !== 'password-reset') {
        throw new UnauthorizedException('Invalid reset token');
      }

      
      const user = await this.usersRepository.findOne({
        where: { id: payload.sub },
      });
      if (!user) {
        throw new UnauthorizedException('Invalid reset token');
      }

      user.password = await bcrypt.hash(resetPasswordDto.password, 12);
      await this.usersRepository.save(user);

      return { message: 'Password reset successfully' };
    } catch {
      throw new UnauthorizedException('Reset token is invalid or expired');
    }
  }
}
