/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { TaskManagerView } from './components/TaskManagerView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { HabitTrackerView } from './components/HabitTrackerView.tsx';
import { PomodoroView } from './components/PomodoroView.tsx';
import { GoalsView } from './components/GoalsView.tsx';
import { JournalView } from './components/JournalView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { AIAssistantView } from './components/AIAssistantView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

function TimeMasterContent() {
  const { workspace, activeNav } = useWorkspace();

  if (!workspace) {
    return <AuthScreen />;
  }

  return (
    <AppShell>
      {activeNav === 'dashboard' && <DashboardView />}
      {activeNav === 'tasks' && <TaskManagerView />}
      {activeNav === 'calendar' && <CalendarView />}
      {activeNav === 'habits' && <HabitTrackerView />}
      {activeNav === 'pomodoro' && <PomodoroView />}
      {activeNav === 'goals' && <GoalsView />}
      {activeNav === 'journal' && <JournalView />}
      {activeNav === 'analytics' && <AnalyticsView />}
      {activeNav === 'ai' && <AIAssistantView />}
      {activeNav === 'settings' && <SettingsView />}
    </AppShell>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <TimeMasterContent />
    </WorkspaceProvider>
  );
}
