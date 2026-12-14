import type { Prisma } from "../../generated/prisma/client";

export type AlertWithUser = Prisma.AlertGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        email: true;
        firstName: true;
        lastName: true;
      };
    };
  };
}>;