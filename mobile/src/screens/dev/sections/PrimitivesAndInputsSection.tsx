import React, { useState } from 'react';

import {
  Avatar,
  Badge,
  Box,
  Button,
  Checkbox,
  Chip,
  DatePicker,
  Divider,
  FilePicker,
  HStack,
  IconButton,
  Logo,
  type PickedFileInfo,
  RadioGroup,
  SearchBar,
  SectionHeader,
  SegmentedControl,
  Select,
  Switch,
  Tag,
  Text,
  TextInput,
  VStack,
} from '../../../components';
import { useTheme } from '../../../theme';

const DEPT_OPTIONS = [
  { label: 'Computer Science', value: 'cse', subtitle: 'B.Tech · Block A' },
  { label: 'Electronics & Comm', value: 'ece', subtitle: 'B.Tech · Block C' },
  { label: 'Business Analytics', value: 'mba', subtitle: 'Postgrad · Block D' },
] as const;

export function PrimitivesAndInputsSection() {
  const { isDark } = useTheme();
  const [chipSelected, setChipSelected] = useState(true);
  const [search, setSearch] = useState('');
  const [email, setEmail] = useState('ananya@hellocampus.edu');
  const [pass, setPass] = useState('Campus@2026');
  const [dept, setDept] = useState<string>('cse');
  const [date, setDate] = useState<Date>(() => new Date(2026, 10, 30));
  const [checked, setChecked] = useState(true);
  const [radioVal, setRadioVal] = useState('student');
  const [notifyOn, setNotifyOn] = useState(true);
  const [segment, setSegment] = useState('day');
  const [file, setFile] = useState<PickedFileInfo | null>({
    name: 'DSA_Unit3_Notes.pdf',
    sizeLabel: '1.4 MB · PDF',
  });

  return (
    <VStack gap={20}>
      <SectionHeader
        title="Brand & Typography"
        subtitle="Plus Jakarta Sans · Strict surface rules"
      />
      <Box bg="surface" p={16} radius="xl" border>
        <VStack gap={12}>
          <Logo variant="full" tone={isDark ? 'white' : 'black'} size={24} />
          <Box bg="dark" p={12} radius="lg">
            <Logo variant="full" tone="lime" surfaceTone="dark" size={22} />
          </Box>
          <Divider />
          <Text variant="display">Display 32</Text>
          <Text variant="h1">Heading 1 · 26</Text>
          <Text variant="h2">Heading 2 · 22</Text>
          <Text variant="h3">Heading 3 · 18</Text>
          <Text variant="title">Title · 16 SemiBold</Text>
          <Text variant="body">Body · 15 Regular — Your Campus. Your World.</Text>
          <Text variant="bodySmall" tone="secondary">
            Body Small · 13 Secondary contrast verified
          </Text>
          <HStack gap={8} wrap="wrap">
            <Text variant="label" tone="accent">
              LABEL · 13
            </Text>
            <Text variant="caption" tone="secondary">
              CAPTION · 11
            </Text>
          </HStack>
        </VStack>
      </Box>

      <SectionHeader title="Avatars, Badges, Chips & Tags" />
      <Box bg="surface" p={16} radius="xl" border>
        <VStack gap={12}>
          <HStack gap={12} wrap="wrap">
            <Avatar name="Ananya Rao" size="sm" tone="lime" />
            <Avatar name="Vikram Menon" size="md" tone="dark" />
            <Avatar name="Priya Nair" size="lg" tone="neutral" />
            <Badge count={4} tone="accent" />
            <Badge count={120} maxCount={99} tone="danger" />
            <Badge dot tone="accent" />
          </HStack>
          <HStack gap={8} wrap="wrap">
            <Chip
              label="Selected Filter"
              selected={chipSelected}
              leftIcon="check"
              onPress={() => setChipSelected((v) => !v)}
            />
            <Chip label="Disabled" disabled onPress={() => {}} />
            <Tag label="Lime Tag" tone="lime" />
            <Tag label="Present" tone="success" icon="check-circle-2" />
            <Tag label="Warning" tone="warning" icon="alert-triangle" />
            <Tag label="Danger" tone="danger" icon="x-circle" />
          </HStack>
        </VStack>
      </Box>

      <SectionHeader title="Buttons & Controls" />
      <Box bg="surface" p={16} radius="xl" border>
        <VStack gap={12}>
          <HStack gap={8} wrap="wrap">
            <Button label="Primary CTA" variant="primary" leftIcon="plus" onPress={() => {}} />
            <Button label="Secondary" variant="secondary" onPress={() => {}} />
            <Button label="Ghost" variant="ghost" onPress={() => {}} />
            <Button label="Danger" variant="danger" leftIcon="trash-2" onPress={() => {}} />
          </HStack>
          <HStack gap={8} wrap="wrap">
            <Button label="Loading" loading variant="primary" />
            <Button label="Disabled" disabled variant="primary" />
            <IconButton icon="bell" accessibilityLabel="Notifications" variant="surface" />
            <IconButton icon="plus" accessibilityLabel="Create" variant="accent" />
          </HStack>
          <Divider />
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search courses or notes"
          />
          <TextInput
            label="College Email"
            leftIcon="user"
            value={email}
            onChangeText={setEmail}
            helperText="Use your official @hellocampus.edu ID"
          />
          <TextInput label="Password" isPassword value={pass} onChangeText={setPass} />
          <TextInput label="Invalid Field" value="bad-id" error="Enter a valid roll number" />
          <Select label="Department" value={dept} options={DEPT_OPTIONS} onChange={setDept} />
          <DatePicker label="Session Date" value={date} onChange={setDate} />
          <SegmentedControl
            value={segment}
            onChange={setSegment}
            options={[
              { label: 'Day View', value: 'day' },
              { label: 'Week Cycle', value: 'week' },
            ]}
          />
          <Checkbox
            label="Acknowledge lab guidelines"
            description="Required before submitting Week 4 assignment"
            checked={checked}
            onChange={setChecked}
          />
          <RadioGroup
            value={radioVal}
            onChange={setRadioVal}
            options={[
              { label: 'Student View', value: 'student' },
              { label: 'Faculty View', value: 'faculty' },
            ]}
          />
          <Switch
            label="Push Reminders"
            description="Notify 10 mins before class starts"
            value={notifyOn}
            onValueChange={setNotifyOn}
          />
          <FilePicker
            label="Submission Attachment"
            selectedFile={file}
            onPick={() => setFile({ name: 'Assignment_Final.pdf', sizeLabel: '2.1 MB · PDF' })}
            onClear={() => setFile(null)}
          />
        </VStack>
      </Box>
    </VStack>
  );
}
