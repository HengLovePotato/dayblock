import { IsBoolean, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { Trim } from '../common/dto.js';
import { AREA_COLORS, type AreaColor } from '../domain/palette.js';

const COLOR_MESSAGE = `Pick one of: ${AREA_COLORS.join(', ')}.`;

export class CreateAreaDto {
  /** 1–40 characters, unique per user ignoring case. */
  @Trim()
  @IsString()
  @Length(1, 40, { message: 'Area names are 1–40 characters.' })
  name: string;

  @IsOptional()
  @IsIn(AREA_COLORS, { message: COLOR_MESSAGE })
  color?: AreaColor;
}

export class UpdateAreaDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, 40, { message: 'Area names are 1–40 characters.' })
  name?: string;

  @IsOptional()
  @IsIn(AREA_COLORS, { message: COLOR_MESSAGE })
  color?: AreaColor;

  /** Archived areas keep their history but cannot take new tasks. */
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class AreaDto {
  id: string;
  name: string;
  color: AreaColor;
  archived: boolean;
  /** Open tasks in this area. */
  openTasks: number;
  createdAt: string;
}

export class AreaRefDto {
  id: string;
  name: string;
  color: AreaColor;
}
