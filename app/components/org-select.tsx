"use client";

export type OrgDepartment = {
  id: string;
  name: string;
  code?: string | null;
  subsidiaryId?: string | null;
  subsidiaryName?: string | null;
  subsidiaryCode?: string | null;
};

const subsidiaryOrder = ["HQ", "ADM", "TECH", "EDU", "FRM", "BIF", "CON", "MED", "LEG", "TSI"];

export function groupBySubsidiary(departments: OrgDepartment[]) {
  const groups = new Map<string, { id: string; name: string; code: string; departments: OrgDepartment[] }>();
  for (const department of departments) {
    if (!department.subsidiaryId || !department.subsidiaryName) continue;
    const current = groups.get(department.subsidiaryId);
    if (current) current.departments.push(department);
    else {
      groups.set(department.subsidiaryId, {
        id: department.subsidiaryId,
        name: department.subsidiaryName,
        code: department.subsidiaryCode ?? "",
        departments: [department]
      });
    }
  }
  return Array.from(groups.values()).sort((a, b) => {
    const aIndex = subsidiaryOrder.indexOf(a.code);
    const bIndex = subsidiaryOrder.indexOf(b.code);
    return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
  });
}

export function SubsidiaryDepartmentFields({
  departments,
  subsidiaryId,
  departmentId,
  onSubsidiaryId,
  onDepartmentId,
  departmentName,
  departmentOptional,
  subsidiaryError,
  departmentError,
  subsidiaryInputId,
  departmentInputId,
  controlClassName
}: {
  departments: OrgDepartment[];
  subsidiaryId: string;
  departmentId: string;
  onSubsidiaryId: (id: string) => void;
  onDepartmentId: (id: string) => void;
  departmentName?: string;
  departmentOptional?: boolean;
  subsidiaryError?: string;
  departmentError?: string;
  subsidiaryInputId?: string;
  departmentInputId?: string;
  controlClassName?: string;
}) {
  const groups = groupBySubsidiary(departments);
  const selected = groups.find((group) => group.id === subsidiaryId);
  const inner = selected?.departments ?? [];

  if (!groups.length) {
    return (
      <p className="text-sm text-slate-600 md:col-span-2">
        Subsidiaries are not in the database yet. Run supabase/migrations/202610010003_subsidiaries.sql in the Supabase SQL editor, then refresh.
      </p>
    );
  }

  const baseControl = `form-control ${controlClassName ?? ""}`.trim();

  return (
    <>
      <label className="block">
        <span className="field-label">Subsidiary</span>
        <select
          id={subsidiaryInputId}
          name="subsidiaryId"
          value={subsidiaryId}
          onChange={(event) => {
            onSubsidiaryId(event.target.value);
            onDepartmentId("");
          }}
          aria-invalid={Boolean(subsidiaryError)}
          className={`${baseControl} ${
            subsidiaryError ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
          }`}
          required
        >
          <option value="">Select subsidiary</option>
          {groups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
              {group.code ? ` (${group.code})` : ""}
            </option>
          ))}
        </select>
        {subsidiaryError && <span className="mt-1.5 block text-xs font-medium text-rose-600">{subsidiaryError}</span>}
      </label>
      <label className="block">
        <span className="field-label">{departmentName ?? "Department"}</span>
        <select
          id={departmentInputId}
          name="departmentId"
          value={departmentId}
          onChange={(event) => onDepartmentId(event.target.value)}
          aria-invalid={Boolean(departmentError)}
          className={`${baseControl} ${
            departmentError ? "!border-rose-500 !ring-4 !ring-rose-100" : ""
          }`}
          required={!departmentOptional}
          disabled={!subsidiaryId}
        >
          <option value="">{subsidiaryId ? (departmentOptional ? "Whole subsidiary" : "Select department") : "Select a subsidiary first"}</option>
          {inner.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
              {department.code ? ` (${department.code})` : ""}
            </option>
          ))}
        </select>
        {departmentError && <span className="mt-1.5 block text-xs font-medium text-rose-600">{departmentError}</span>}
      </label>
    </>
  );
}
