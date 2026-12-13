export type UserRole = "attendee" | "organizer";

export interface AuthenticatedUser {
  id: string | number;
  role: UserRole;
}

export interface ErrorResponse {
  success: false;
  message: string;
  errors?: Array<{ field: string; message: string }>;
}