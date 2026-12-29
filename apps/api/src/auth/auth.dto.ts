import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TIME_MESSAGE, TIME_PATTERN, Trim } from '../common/dto.js';

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class RegisterDto {
  /** Sign-in email; stored lower-case. */
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  /** At least 8 characters. */
  @IsString()
  @MinLength(8, { message: 'Use at least 8 characters for the password.' })
  @MaxLength(128)
  password: string;

  @Trim()
  @IsString()
  @Length(1, 60, { message: 'Your name must be 1–60 characters.' })
  displayName: string;

  /** IANA time zone, e.g. "Asia/Kuala_Lumpur". Defaults to UTC. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class LoginDto {
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class UpdateSettingsDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 60)
  displayName?: string;

  /** IANA time zone that decides what "today" and "now" mean. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  /** Start of the working window, "HH:MM". */
  @IsOptional()
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  dayStart?: string;

  /** End of the working window, "HH:MM" (at least an hour after the start). */
  @IsOptional()
  @Matches(TIME_PATTERN, { message: TIME_MESSAGE })
  dayEnd?: string;

  /** Gap the planner keeps between blocks (0–30). */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  bufferMinutes?: number;

  /** Shortest task block the planner will create (10–120). */
  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(120)
  minChunkMinutes?: number;

  /** Longest task block before work is split (30–240, not below the minimum chunk). */
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(240)
  maxBlockMinutes?: number;
}

export class UserDto {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  /** Working window start, "HH:MM". */
  dayStart: string;
  /** Working window end, "HH:MM". */
  dayEnd: string;
  bufferMinutes: number;
  minChunkMinutes: number;
  maxBlockMinutes: number;
  createdAt: string;
}

export class AuthResponseDto {
  user: UserDto;
  /** The session token, for API clients that send `Authorization: Bearer`. Browsers use the cookie. */
  token: string;
  expiresAt: string;
}

export class SessionDto {
  /** Null when there is no valid session. */
  user: UserDto | null;
}
