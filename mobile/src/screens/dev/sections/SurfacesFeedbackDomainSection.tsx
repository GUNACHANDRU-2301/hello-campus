import React, { useState } from 'react';

import {
  ActionSheet,
  AnnouncementCard,
  AssignmentCard,
  AttendanceRing,
  AttendanceStatusToggle,
  Banner,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  HStack,
  ListItem,
  MaterialItem,
  Modal,
  NotificationItem,
  OfflineBanner,
  SectionHeader,
  SkeletonCard,
  StatTile,
  Text,
  TimetableSlot,
  useToast,
  VStack,
  DayOrderPill,
} from '../../../components';
import { CAMPUS_RULES, getDayOrderLabels } from '../../../config/campusRules';
import type { AttendanceStatus } from '../../../repositories/types';

export function SurfacesFeedbackDomainSection() {
  const { showToast } = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [actionOpen, setActionOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState(1);
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('present');
  const dayLabels = getDayOrderLabels(CAMPUS_RULES.dayOrderCycleLength);

  return (
    <VStack gap={20}>
      <SectionHeader title="Surfaces & Overlays" />
      <VStack gap={12}>
        <Card variant="elevated">
          <ListItem
            leadingIcon="book-open"
            title="Operating Systems"
            subtitle="CS304 · Prof. Arvind Iyer"
            showChevron
            onPress={() => showToast({ message: 'Opened CS304 overview', tone: 'info' })}
          />
        </Card>
        <Banner
          tone="warning"
          title="Attendance edit window"
          message={`Faculty edits remain open for ${CAMPUS_RULES.attendanceEditWindowHours} hours after class.`}
        />
        <HStack gap={8} wrap="wrap">
          <Button
            label="BottomSheet"
            variant="secondary"
            size="sm"
            onPress={() => setSheetOpen(true)}
          />
          <Button label="Modal" variant="secondary" size="sm" onPress={() => setModalOpen(true)} />
          <Button
            label="ActionSheet"
            variant="secondary"
            size="sm"
            onPress={() => setActionOpen(true)}
          />
          <Button
            label="Show Toast"
            variant="primary"
            size="sm"
            onPress={() => showToast({ message: 'Attendance saved for Period 2', tone: 'success' })}
          />
        </HStack>
      </VStack>

      <SectionHeader title="Mandatory Feedback States" />
      <VStack gap={12}>
        <OfflineBanner
          onRetry={() => showToast({ message: 'Checking connection...', tone: 'info' })}
        />
        <SkeletonCard />
        <EmptyState
          title="No assignments due"
          message="You are all caught up for this week."
          actionLabel="View completed"
          onAction={() => {}}
        />
        <ErrorState
          message="Unable to reach campus timetable service."
          onRetry={() => showToast({ message: 'Retrying...', tone: 'neutral' })}
        />
      </VStack>

      <SectionHeader
        title="Campus Domain Components"
        subtitle={`Dynamic ${CAMPUS_RULES.dayOrderCycleLength}-day cycle · ${CAMPUS_RULES.lowAttendanceThresholdPercent}% threshold`}
      />
      <VStack gap={12}>
        <HStack gap={8} wrap="wrap">
          {dayLabels.map((_, idx) => (
            <DayOrderPill
              key={idx + 1}
              dayOrder={idx + 1}
              isToday={idx === 0}
              selected={selectedDay === idx + 1}
              onPress={() => setSelectedDay(idx + 1)}
            />
          ))}
        </HStack>

        <TimetableSlot
          periodNumber={2}
          startTime="09:50"
          endTime="10:40"
          courseCode="CS302"
          courseTitle="Database Management Systems"
          room="LH-204"
          instructorOrBatch="Dr. Meera Krishnan"
          isCurrent
        />

        <Card variant="elevated">
          <VStack gap={12}>
            <HStack gap={16} justify="space-around" wrap="wrap">
              <AttendanceRing percentage={84} attended={42} total={50} />
              <AttendanceRing percentage={68} attended={34} total={50} />
            </HStack>
            <AttendanceStatusToggle value={attStatus} onChange={setAttStatus} />
          </VStack>
        </Card>

        <HStack gap={12} wrap="wrap">
          <StatTile
            label="TODAY CLASSES"
            value="4"
            hint="2 remaining"
            icon="clock"
            tone="darkAccent"
          />
          <StatTile label="PENDING TASKS" value="3" hint="1 due tomorrow" icon="clipboard-list" />
        </HStack>

        <AssignmentCard
          dueLabel="Due in 2 days"
          item={{
            id: 'a1',
            courseCode: 'CS302',
            courseTitle: 'DBMS',
            title: 'B+ Tree Indexing Lab Report',
            description: 'Submit PDF report',
            dueAtIso: '2026-12-02T17:00:00Z',
            status: 'pending',
          }}
        />

        <MaterialItem
          dateLabel="Nov 28"
          onOpen={() => {}}
          item={{
            id: 'm1',
            courseCode: 'CS304',
            courseTitle: 'OS',
            title: 'Deadlocks & Synchronization Slides',
            fileType: 'slides',
            sizeLabel: '3.2 MB',
            uploadedAtIso: '2026-11-28T10:00:00Z',
            downloadUrl: 'https://example.edu/slides.pdf',
          }}
        />

        <AnnouncementCard
          timeLabel="2h ago"
          item={{
            id: 'n1',
            title: 'End-Semester Lab Schedule Published',
            body: 'Check your batch slot allocations in Timetable before Friday.',
            category: 'exam',
            priority: 'high',
            publishedAtIso: '2026-11-30T10:00:00Z',
            isUnread: true,
          }}
        />

        <NotificationItem
          title="Assignment Graded"
          body="Algorithms Lab 3 scored 19/20"
          timeLabel="15m ago"
          isUnread
          onPress={() => {}}
        />
      </VStack>

      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Sample BottomSheet"
      >
        <Text variant="body" tone="secondary">
          Safe-area aware sheet supporting Android hardware back button.
        </Text>
      </BottomSheet>

      <Modal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Action"
        footer={<Button label="Close" onPress={() => setModalOpen(false)} />}
      >
        <Text variant="body" tone="secondary">
          Dialogs maintain high contrast in both light and dark modes.
        </Text>
      </Modal>

      <ActionSheet
        visible={actionOpen}
        onClose={() => setActionOpen(false)}
        title="Attachment Options"
        options={[
          { id: 'edit', label: 'Rename File', icon: 'edit-3', onPress: () => {} },
          {
            id: 'del',
            label: 'Remove Attachment',
            icon: 'trash-2',
            destructive: true,
            onPress: () => {},
          },
        ]}
      />
    </VStack>
  );
}
