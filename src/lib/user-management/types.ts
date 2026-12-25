export type PeopleDivision = {
  id: number;
  nameEn: string | null;
  nameCn: string | null;
};

export type PeopleAccount = {
  systemUserId: number;
  roleId: number | null;
  roleName: string | null;
  isActive: boolean;
};

export type PeopleEmployee = {
  positionId: number | null;
  positionNameEn: string | null;
  positionNameCn: string | null;
  employmentStatus: string | null;
  employmentType: string | null;
  joinDate: string | null;
  workLocation: string | null;
  managerId: number | null;
  managerEmployeeNo: string | null;
  managerNameEn: string | null;
  managerNameCn: string | null;
  includeInSchedule: boolean;
  includeInAttendance: boolean;
  attendanceEndDate: string | null;
  statusReason: string | null;
  showInOrgChart: boolean;
  showInDirectory: boolean;
};

export type PeoplePic = {
  isPic: boolean;
  /** PIC division is the person's division; null when not a PIC. */
  divisionId: number | null;
  divisionNameEn: string | null;
  divisionNameCn: string | null;
};

export type PeopleRow = {
  userId: number;
  employeeNo: string | null;
  nameEn: string | null;
  nameCn: string | null;
  divisionId: number | null;
  divisionNameEn: string | null;
  divisionNameCn: string | null;
  account: PeopleAccount | null;
  employee: PeopleEmployee | null;
  pic: PeoplePic;
};

export type PeopleResponse = {
  rows: PeopleRow[];
  divisions: PeopleDivision[];
};
