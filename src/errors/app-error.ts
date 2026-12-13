export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly errors?: ValidationErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
  }
}