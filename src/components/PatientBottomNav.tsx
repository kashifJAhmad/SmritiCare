import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';

export type PatientTab = 'home' | 'games' | 'schedule' | 'memory' | 'profile';

export const PATIENT_BOTTOM_CONTENT_CLEARANCE = 96;

type Props = {
  activeTab: PatientTab;
  onHome?: () => void;
  onGames?: () => void;
  onSchedule?: () => void;
  onMemory?: () => void;
  onProfile?: () => void;
};

const tabs: Array<{
  id: PatientTab;
  label: string;
  icon: 'home' | 'sports-esports' | 'calendar-today' | 'favorite' | 'person';
  callback: keyof Omit<Props, 'activeTab'>;
}> = [
  { id: 'home', label: 'Home', icon: 'home', callback: 'onHome' },
  { id: 'games', label: 'Games', icon: 'sports-esports', callback: 'onGames' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar-today', callback: 'onSchedule' },
  { id: 'memory', label: 'Memories', icon: 'favorite', callback: 'onMemory' },
  { id: 'profile', label: 'Profile', icon: 'person', callback: 'onProfile' },
];

export default function PatientBottomNav(props: Props) {
  return (
    <View style={styles.container} accessibilityRole="tablist" accessibilityLabel="Main navigation">
      {tabs.map((tab) => {
        const selected = tab.id === props.activeTab;
        const onPress = props[tab.callback];

        return (
          <Pressable
            key={tab.id}
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected, disabled: !onPress }}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.tabSelected,
              pressed && styles.tabPressed,
            ]}
          >
            <MaterialIcons
              name={tab.icon}
              size={23}
              color={selected ? COLORS.primary : COLORS.textSecondary}
            />
            <Text style={[styles.label, selected && styles.labelSelected]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const COLORS = {
  background: '#FFFFFF',
  primary: '#3F6F45',
  selected: '#E5F0E1',
  textSecondary: '#565A52',
  outline: '#CDD2C8',
};

const styles = StyleSheet.create({
  container: {
    height: 72,
    width: '100%',
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderTopColor: COLORS.outline,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
    paddingVertical: 5,
  },
  tab: {
    flex: 1,
    minHeight: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  tabSelected: {
    backgroundColor: COLORS.selected,
  },
  tabPressed: {
    opacity: 0.68,
  },
  label: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  labelSelected: {
    color: COLORS.primary,
    fontWeight: '800',
  },
});
