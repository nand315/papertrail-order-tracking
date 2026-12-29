import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
} from 'class-validator';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AdvanceOrderDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Actor name is required.' })
  actorName!: string;

  @IsInt({ message: 'expectedVersion must be an integer.' })
  @Min(1, { message: 'expectedVersion must be at least 1.' })
  expectedVersion!: number;
}

export class HoldOrderDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Actor name is required.' })
  actorName!: string;

  @IsInt({ message: 'expectedVersion must be an integer.' })
  @Min(1, { message: 'expectedVersion must be at least 1.' })
  expectedVersion!: number;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Hold reason is required and cannot be blank.' })
  reason!: string;
}

export class UnholdOrderDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Actor name is required.' })
  actorName!: string;

  @IsInt({ message: 'expectedVersion must be an integer.' })
  @Min(1, { message: 'expectedVersion must be at least 1.' })
  expectedVersion!: number;
}

export class CustomerStatusDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Order reference is required.' })
  reference!: string;

  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Email address is required.' })
  email!: string;
}
