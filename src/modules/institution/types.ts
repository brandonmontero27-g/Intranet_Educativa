import type {
  Institution,
  EducationLevel,
  Grade,
  Section,
} from "@prisma/client";

export type InstitutionWithLevels = Institution & {
  educationLevels: (EducationLevel & {
    grades: (Grade & {
      sections: Section[];
    })[];
  })[];
};

export type EducationLevelInput = {
  name: string;
  isEnabled: boolean;
  displayOrder: number;
};
