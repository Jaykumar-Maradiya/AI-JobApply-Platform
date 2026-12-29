import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const preference = await prisma.jobPreference.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  });

  return NextResponse.json({ preference });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = (await req.json()) as {
    jobTitles?: string[];
    industries?: string[];
    locations?: string[];
    workModes?: string[];
    minExperience?: number;
    maxExperience?: number;
    expectedSalaryMin?: number | null;
    expectedSalaryMax?: number | null;
    salaryCurrency?: string;
    employmentTypes?: string[];
    minMatchScore?: number;
    educationLevel?: string | null;
    skills?: string[];
    excludedCompanies?: string[];
    preferredCompanies?: string[];
    scheduleInterval?: string;
    autoApplyEnabled?: boolean;
  };

  const preference = await prisma.jobPreference.upsert({
    where: { userId: user.id },
    update: {
      jobTitlesJson: body.jobTitles ? JSON.stringify(body.jobTitles) : undefined,
      industriesJson: body.industries ? JSON.stringify(body.industries) : undefined,
      locationsJson: body.locations ? JSON.stringify(body.locations) : undefined,
      workModesJson: body.workModes ? JSON.stringify(body.workModes) : undefined,
      minExperience:
        typeof body.minExperience === "number" ? body.minExperience : undefined,
      maxExperience:
        typeof body.maxExperience === "number" ? body.maxExperience : undefined,
      expectedSalaryMin:
        body.expectedSalaryMin !== undefined ? body.expectedSalaryMin : undefined,
      expectedSalaryMax:
        body.expectedSalaryMax !== undefined ? body.expectedSalaryMax : undefined,
      salaryCurrency: body.salaryCurrency,
      employmentTypesJson: body.employmentTypes
        ? JSON.stringify(body.employmentTypes)
        : undefined,
      minMatchScore:
        typeof body.minMatchScore === "number"
          ? Math.max(0, Math.min(100, body.minMatchScore))
          : undefined,
      educationLevel: body.educationLevel,
      skillsJson: body.skills ? JSON.stringify(body.skills) : undefined,
      excludedCompaniesJson: body.excludedCompanies
        ? JSON.stringify(body.excludedCompanies)
        : undefined,
      preferredCompaniesJson: body.preferredCompanies
        ? JSON.stringify(body.preferredCompanies)
        : undefined,
      scheduleInterval: body.scheduleInterval,
      autoApplyEnabled:
        typeof body.autoApplyEnabled === "boolean" ? body.autoApplyEnabled : undefined,
    },
    create: {
      userId: user.id,
    },
  });

  return NextResponse.json({ preference });
}
