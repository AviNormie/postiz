import { IsDefined, IsString, MinLength } from 'class-validator';

export class EditPublishedPostDto {
  @IsDefined()
  @IsString()
  @MinLength(1)
  content: string;
}
