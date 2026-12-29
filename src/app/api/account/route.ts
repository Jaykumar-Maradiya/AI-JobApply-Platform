import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { deleteUserStorageDirectory } from "@/lib/storage";

export async function DELETE() {
  const { user, error } = await requireAuth();
  if (error) return error;

  try {
    await deleteUserStorageDirectory(user.id);
    await prisma.user.delete({ where: { id: user.id } });
    return NextResponse.json({ success: true, message: "Account and all local data deleted." });
  } catch (err) {
    console.error("Account deletion error:", err);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
