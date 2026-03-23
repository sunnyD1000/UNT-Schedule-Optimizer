declare namespace Express {
  interface Request {
    user?: {
      euid: string | null;
      id: number;
      name: string;
      role: "guest" | "student";
    };
  }
}
