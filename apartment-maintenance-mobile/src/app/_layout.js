import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../lib/auth";
import { Button, Loading, styles } from "../ui";

function Navigator() {
  const { ready, offline, retry, user } = useAuth();
  if (!ready) return <Loading />;
  if (offline) {
    return (
      <View style={styles.center}>
        <Text style={styles.strong}>Cannot reach the server.</Text>
        <Text style={styles.muted}>Check your connection and try again.</Text>
        <Button title="Try again" onPress={retry} />
      </View>
    );
  }
  return (
    <Stack>
      <Stack.Protected guard={Boolean(user)}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="complaint/[id]" options={{ title: "Complaint" }} />
        <Stack.Screen name="repair/[id]" options={{ title: "Repair request" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Navigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
