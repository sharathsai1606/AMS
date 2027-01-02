import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/api";
import { Button, colors, styles } from "../ui";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();

  const submit = async () => {
    if (!email.trim() || !password) return setError("Enter your email address and password");
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ backgroundColor: colors.navy, padding: 24, paddingTop: insets.top + 24, flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ backgroundColor: colors.blue, borderRadius: 10, padding: 8 }}>
            <Ionicons name="business" size={24} color="#fff" />
          </View>
          <View>
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700" }}>SV Prime</Text>
            <Text style={{ color: "#94a3b8" }}>Apartment Portal</Text>
          </View>
        </View>
        <View style={{ padding: 20, gap: 14 }}>
          <Text style={{ fontSize: 22, fontWeight: "700", color: colors.text }}>Sign in</Text>
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Email address</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" accessibilityLabel="Email address" />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Password</Text>
            <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="current-password" accessibilityLabel="Password" onSubmitEditing={submit} />
          </View>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Button title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy} />
          <Text style={styles.muted}>Accounts are for apartment members. Ask the committee to add you.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
