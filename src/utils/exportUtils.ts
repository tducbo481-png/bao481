import type { WorkspaceData } from '../types/timemaster.ts';
import { CATEGORY_LABELS, PRIORITY_LABELS, STATUS_LABELS } from './timeUtils.ts';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportWorkspaceCsv(workspace: WorkspaceData) {
  const headers = [
    'Loại',
    'Tiêu đề',
    'Danh mục',
    'Mức độ ưu tiên',
    'Trạng thái',
    'Ngày bắt đầu',
    'Hạn chót',
    'Dự kiến (phút)',
    'Thực tế tập trung (phút)',
  ];
  const rows = workspace.tasks.map((t) => [
    'Công việc',
    t.title,
    CATEGORY_LABELS[t.category],
    PRIORITY_LABELS[t.priority],
    STATUS_LABELS[t.status],
    t.startDate,
    t.dueDate,
    t.estimatedMinutes,
    t.actualFocusMinutes,
  ]);
  const eventRows = workspace.events.map((e) => [
    'Sự kiện',
    e.title,
    CATEGORY_LABELS[e.category],
    '-',
    `${e.startTime} - ${e.endTime}`,
    e.date,
    e.date,
    '-',
    '-',
  ]);
  const csvContent =
    '\uFEFF' +
    [headers, ...rows, ...eventRows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');
  triggerDownload(
    `timemaster-du-lieu-${new Date().toISOString().slice(0, 10)}.csv`,
    csvContent,
    'text/csv;charset=utf-8;'
  );
}

function escapeXml(value: string | number | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportWorkspaceExcel(workspace: WorkspaceData) {
  const taskRowsXml = workspace.tasks
    .map(
      (t) => `<Row>
        <Cell><Data ss:Type="String">${escapeXml(t.title)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(CATEGORY_LABELS[t.category])}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(PRIORITY_LABELS[t.priority])}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(STATUS_LABELS[t.status])}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(t.dueDate)}</Data></Cell>
        <Cell><Data ss:Type="Number">${t.estimatedMinutes}</Data></Cell>
        <Cell><Data ss:Type="Number">${t.actualFocusMinutes}</Data></Cell>
      </Row>`
    )
    .join('\n');

  const habitRowsXml = workspace.habits
    .map(
      (h) => `<Row>
        <Cell><Data ss:Type="String">${escapeXml(h.title)}</Data></Cell>
        <Cell><Data ss:Type="String">${escapeXml(CATEGORY_LABELS[h.category])}</Data></Cell>
        <Cell><Data ss:Type="Number">${h.targetDaysPerWeek}</Data></Cell>
        <Cell><Data ss:Type="Number">${h.completedDates.length}</Data></Cell>
      </Row>`
    )
    .join('\n');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="CongViec">
    <Table>
      <Row>
        <Cell><Data ss:Type="String">Tên công việc</Data></Cell>
        <Cell><Data ss:Type="String">Danh mục</Data></Cell>
        <Cell><Data ss:Type="String">Ưu tiên</Data></Cell>
        <Cell><Data ss:Type="String">Trạng thái</Data></Cell>
        <Cell><Data ss:Type="String">Hạn hoàn thành</Data></Cell>
        <Cell><Data ss:Type="String">Dự kiến (phút)</Data></Cell>
        <Cell><Data ss:Type="String">Tập trung (phút)</Data></Cell>
      </Row>
      ${taskRowsXml}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="ThoiQuen">
    <Table>
      <Row>
        <Cell><Data ss:Type="String">Thói quen</Data></Cell>
        <Cell><Data ss:Type="String">Danh mục</Data></Cell>
        <Cell><Data ss:Type="String">Mục tiêu/tuần</Data></Cell>
        <Cell><Data ss:Type="String">Tổng ngày đạt</Data></Cell>
      </Row>
      ${habitRowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  triggerDownload(
    `timemaster-bao-cao-${new Date().toISOString().slice(0, 10)}.xls`,
    workbookXml,
    'application/vnd.ms-excel;charset=utf-8;'
  );
}

export function exportWorkspaceJsonBackup(workspace: WorkspaceData) {
  triggerDownload(
    `timemaster-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(workspace, null, 2),
    'application/json;charset=utf-8;'
  );
}
