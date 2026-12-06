import "server-only";
import { isAdmin, requireUser } from "./auth";
import { db } from "./db";

/** Everything the app shell needs, for server pages. */
export async function shellData() {
  const user = await requireUser();
  const projectCount = await db.project.count({ where: { userId: user.id } });
  return {
    user,
    projectCount,
    shellUser: { name: user.name, email: user.email, credits: user.credits, isAdmin: isAdmin(user.email) },
  };
}
