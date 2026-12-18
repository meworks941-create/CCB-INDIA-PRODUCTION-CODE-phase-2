import type { Workspace } from './access'
export type ProfessionalProfile={display_name:string;description:string;location:string|null;category:string|null;professional_url:string|null;revision:string}
export type AuthenticatedWorkspaceContext={
 current:Workspace;choices:Workspace[];profile:ProfessionalProfile|null;page:string
 access:{internal_test_access:boolean;simulated_paid_coverage:boolean}
}
