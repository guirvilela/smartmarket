import { router, Tabs } from 'expo-router';
import {
  HouseIcon,
  ListChecksIcon,
  ReceiptTextIcon,
  ScanLineIcon,
  UserRoundIcon,
} from 'lucide-react-native';
import { useColorScheme } from 'nativewind';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { THEME } from '@/lib/theme';

const TAB_BAR_CONTENT_HEIGHT = 58;

export default function TabsLayout() {
  const { colorScheme } = useColorScheme();
  const insets = useSafeAreaInsets();
  const theme = THEME[colorScheme ?? 'light'];
  // The bar must grow by the bottom inset (iPhone home indicator); a fixed height would clip the labels.
  const bottomInset = Math.max(insets.bottom, 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.mutedForeground,
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          height: TAB_BAR_CONTENT_HEIGHT + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
        tabBarItemStyle: { paddingVertical: 2 },
        tabBarLabelStyle: { fontFamily: 'Manrope_500Medium', fontSize: 11 },
        tabBarLabelPosition: 'below-icon',
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Início',
          tabBarIcon: ({ color, size }) => (
            <HouseIcon color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="purchases"
        options={{
          title: 'Histórico',
          tabBarIcon: ({ color, size }) => (
            <ReceiptTextIcon color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Escanear nota',
          tabBarLabel: () => null,
          tabBarButton: () => <ScanTabButton />,
        }}
        listeners={{ tabPress: (event) => event.preventDefault() }}
      />
      <Tabs.Screen
        name="lists"
        options={{
          title: 'Listas',
          tabBarIcon: ({ color, size }) => (
            <ListChecksIcon color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Conta',
          tabBarIcon: ({ color, size }) => (
            <UserRoundIcon color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
    </Tabs>
  );
}

/** Raised primary action in the middle of the tab bar; opens the scanner modal. */
function ScanTabButton() {
  return (
    <View className="flex-1 items-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Escanear nota"
        onPress={() => router.push('/scanner')}
        className="-mt-6 size-16 items-center justify-center rounded-full bg-primary active:bg-primary/90"
        style={{
          shadowColor: '#000',
          shadowOpacity: 0.15,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 6,
        }}>
        <Icon as={ScanLineIcon} size={28} className="text-primary-foreground" strokeWidth={2} />
      </Pressable>
    </View>
  );
}
