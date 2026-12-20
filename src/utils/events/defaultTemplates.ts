import prisma from '../prisma';
import { EventFormConfig } from './formEngine';
import { Prisma, RegistrationType } from '@prisma/client';

export interface DefaultTemplateSeed {
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  registrationType: RegistrationType;
  minTeamSize: number;
  maxTeamSize: number;
  formConfig: EventFormConfig;
}

export const DEFAULT_EVENT_TEMPLATES: DefaultTemplateSeed[] = [
  {
    name: 'Solo Registration',
    slug: 'solo-registration',
    description:
      'Individual participant registration with college type and conditional NIT Silchar Scholar ID.',
    isSystem: true,
    registrationType: RegistrationType.SOLO,
    minTeamSize: 1,
    maxTeamSize: 1,
    formConfig: {
      fields: [
        {
          key: 'collegeType',
          label: 'College Type',
          type: 'select',
          required: true,
          editable: false,
          options: ['nit_silchar', 'other'],
        },
        {
          key: 'collegeName',
          label: 'College Name',
          type: 'text',
          required: true,
          editable: true,
          placeholder: 'Enter your college/institute name',
          visibility: {
            dependsOn: 'collegeType',
            operator: 'equals',
            value: 'other',
          },
        },
        {
          key: 'scholarId',
          label: 'Scholar ID',
          type: 'text',
          required: true,
          editable: true,
          placeholder: 'e.g. 2312001',
          visibility: {
            dependsOn: 'collegeType',
            operator: 'equals',
            value: 'nit_silchar',
          },
        },
        {
          key: 'department',
          label: 'Department / Branch',
          type: 'text',
          required: false,
          editable: true,
          placeholder: 'e.g. CSE',
        },
        {
          key: 'year',
          label: 'Year of Study',
          type: 'select',
          required: false,
          editable: true,
          options: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'PG/PhD'],
        },
      ],
      memberFields: [],
    },
  },
  {
    name: 'Team Standard',
    slug: 'team-standard',
    description:
      'Standard team registration (2 to 5 members including leader) with phone duplicate protection and conditional Scholar IDs.',
    isSystem: true,
    registrationType: RegistrationType.TEAM,
    minTeamSize: 2,
    maxTeamSize: 5,
    formConfig: {
      fields: [
        {
          key: 'collegeType',
          label: 'College Type',
          type: 'select',
          required: true,
          editable: false,
          options: ['nit_silchar', 'other'],
        },
        {
          key: 'collegeName',
          label: 'College Name',
          type: 'text',
          required: true,
          editable: true,
          placeholder: 'Enter your college/institute name',
          visibility: {
            dependsOn: 'collegeType',
            operator: 'equals',
            value: 'other',
          },
        },
        {
          key: 'leaderScholarId',
          label: 'Team Leader Scholar ID',
          type: 'text',
          required: true,
          editable: true,
          placeholder: 'e.g. 2312001',
          visibility: {
            dependsOn: 'collegeType',
            operator: 'equals',
            value: 'nit_silchar',
          },
        },
        {
          key: 'department',
          label: 'Department / Branch',
          type: 'text',
          required: false,
          editable: true,
          placeholder: 'e.g. ECE',
        },
        {
          key: 'year',
          label: 'Year of Study',
          type: 'select',
          required: false,
          editable: true,
          options: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'PG/PhD'],
        },
      ],
      memberFields: [
        {
          key: 'name',
          label: 'Member Name',
          type: 'text',
          required: true,
          editable: true,
          minLength: 2,
        },
        {
          key: 'phone',
          label: 'Member Phone',
          type: 'tel',
          required: true,
          editable: true,
        },
        {
          key: 'email',
          label: 'Member Email',
          type: 'email',
          required: false,
          editable: true,
        },
        {
          key: 'scholarId',
          label: 'Member Scholar ID',
          type: 'text',
          required: true,
          editable: true,
          visibility: {
            dependsOn: 'collegeType',
            operator: 'equals',
            value: 'nit_silchar',
          },
        },
      ],
    },
  },
];

let seededInProcess = false;

export async function ensureDefaultTemplates(): Promise<void> {
  if (seededInProcess) return;

  for (const tpl of DEFAULT_EVENT_TEMPLATES) {
    await prisma.eventTemplate.upsert({
      where: { slug: tpl.slug },
      update: {},
      create: {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        isSystem: tpl.isSystem,
        registrationType: tpl.registrationType,
        minTeamSize: tpl.minTeamSize,
        maxTeamSize: tpl.maxTeamSize,
        formConfig: tpl.formConfig as unknown as Prisma.InputJsonValue,
      },
    });
  }

  seededInProcess = true;
}
