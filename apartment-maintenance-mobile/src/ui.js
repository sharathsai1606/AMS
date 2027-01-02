// The app's building blocks, in the same colours as the website.
import { useState } from "react";
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text,
  TextInput, View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "./lib/api";
import { date, day } from "./lib/format";
import { pickPhotos } from "./lib/files";

export const colors = {
  blue: "#2563eb", navy: "#0f172a", bg: "#f1f5f9", card: "#ffffff", border: "#e2e8f0",
  text: "#0f172a", muted: "#64748b", success: "#16a34a", warning: "#d97706", error: "#dc2626",
};

const TONES = {
  Paid: "green", Resolved: "green", Closed: "gray", Overdue: "red", Unpaid: "amber", "Part paid": "amber",
  Pending: "amber", Urgent: "red", High: "red", Medium: "amber", Low: "gray",
};
const BADGE = { green: ["#dcfce7", "#166534"], amber: ["#fef3c7", "#92400e"], red: ["#fee2e2", "#991b1b"], blue: ["#dbeafe", "#1e40af"], gray: ["#f1f5f9", "#475569"] };

export function Screen({ children, loading, error, onRefresh }) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh && <RefreshControl refreshing={Boolean(loading)} onRefresh={onRefresh} colors={[colors.blue]} />}
    >
      {error ? (
        <Card>
          <Text style={styles.errorText}>{error}</Text>
          {onRefresh && <Button title="Try again" kind="secondary" onPress={onRefresh} />}
        </Card>
      ) : null}
      {children}
    </ScrollView>
  );
}

export const Loading = () => (
  <View style={styles.center}>
    <ActivityIndicator size="large" color={colors.blue} />
  </View>
);

export const Card = ({ title, children, onPress }) => {
  const body = (
    <>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </>
  );
  return onPress ? (
    <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button">{body}</Pressable>
  ) : (
    <View style={styles.card}>{body}</View>
  );
};

export const Muted = ({ children, style }) => <Text style={[styles.muted, style]}>{children}</Text>;
export const Body = ({ children, style }) => <Text style={[styles.body, style]}>{children}</Text>;
export const Strong = ({ children, style }) => <Text style={[styles.strong, style]}>{children}</Text>;
export const Empty = ({ children }) => <Text style={styles.empty}>{children}</Text>;

export const Stats = ({ items }) => (
  <View style={styles.stats}>
    {items.map(([label, value]) => (
      <View key={label} style={styles.stat}>
        <Text style={styles.muted}>{label}</Text>
        <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      </View>
    ))}
  </View>
);

export function Badge({ value, tone }) {
  const [background, color] = BADGE[tone || TONES[value] || "blue"];
  return <Text style={[styles.badge, { backgroundColor: background, color }]}>{value}</Text>;
}

/** A line with text on the left and something short on the right. */
export const Line = ({ children, right }) => (
  <View style={styles.line}>
    <View style={styles.grow}>{children}</View>
    {right ? <View style={styles.right}>{right}</View> : null}
  </View>
);

export function Button({ title, onPress, kind = "primary", icon, small, disabled }) {
  const solid = kind === "primary" || kind === "danger";
  const color = solid ? "#fff" : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, styles[kind], small && styles.small, (pressed || disabled) && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={small ? 15 : 17} color={color} /> : null}
      <Text style={[styles.buttonText, { color }, small && styles.smallText]}>{title}</Text>
    </Pressable>
  );
}

export const Actions = ({ children }) => <View style={styles.actions}>{children}</View>;

export function Chips({ options, value, onChange }) {
  return (
    <View style={styles.actions}>
      {options.map((option) => {
        const [key, label] = Array.isArray(option) ? option : [option, option];
        const on = key === value;
        return (
          <Pressable key={key || "all"} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(key)} style={[styles.chip, on && styles.chipOn]}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Asks before doing something that changes the records. */
export const confirm = (title, message, action) =>
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Yes", onPress: () => Promise.resolve(action()).catch((e) => Alert.alert("Could not do that", errorMessage(e))) },
  ]);

function DateField({ value, onChange, max, min }) {
  const [open, setOpen] = useState(false);
  const current = value ? new Date(`${value}T12:00:00`) : new Date();
  return (
    <>
      <Pressable style={styles.input} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={styles.body}>{value ? date(current) : "Choose a date"}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          value={current}
          mode="date"
          maximumDate={max}
          minimumDate={min}
          onValueChange={(event, picked) => {
            setOpen(false);
            onChange(day(picked));
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
    </>
  );
}

function PhotoField({ value, onChange, limit }) {
  const photos = value || [];
  const add = async (camera) => {
    const picked = await pickPhotos({ camera, limit: limit - photos.length });
    if (picked.length) onChange([...photos, ...picked].slice(0, limit));
  };
  return (
    <View style={{ gap: 8 }}>
      {photos.length > 0 && (
        <View style={styles.actions}>
          {photos.map((photo) => (
            <Pressable key={photo.uri} onPress={() => onChange(photos.filter((p) => p !== photo))} accessibilityLabel="Remove this photo">
              <Image source={{ uri: photo.uri }} style={styles.thumb} />
              <View style={styles.remove}><Ionicons name="close" size={14} color="#fff" /></View>
            </Pressable>
          ))}
        </View>
      )}
      {photos.length < limit && (
        <View style={styles.actions}>
          <Button small kind="secondary" icon="camera-outline" title="Take photo" onPress={() => add(true)} />
          <Button small kind="secondary" icon="image-outline" title="Choose photo" onPress={() => add(false)} />
        </View>
      )}
    </View>
  );
}

const NUMERIC = { keyboardType: "decimal-pad" };

/**
 * A full-screen form. Fields: {name, label, type, options, required, hint, max, min, limit}
 * where type is text (default), number, multiline, choice, date or photos.
 * Closes itself when onSubmit succeeds.
 */
export function FormSheet({ title, fields, initial = {}, submitLabel = "Save", onSubmit, onClose }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();
  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));

  const submit = async () => {
    const missing = fields.find((f) => f.required && String(values[f.name] ?? "").trim() === "");
    if (missing) return setError(`${missing.label} is needed`);
    setBusy(true);
    setError("");
    try {
      await onSubmit(values);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          {fields.map((f) => (
            <View key={f.name} style={{ gap: 6 }}>
              <Text style={styles.label}>{f.label}{f.required ? <Text style={{ color: colors.error }}> *</Text> : null}</Text>
              {f.type === "choice" ? (
                <Chips options={f.options} value={values[f.name]} onChange={(v) => set(f.name, v)} />
              ) : f.type === "date" ? (
                <DateField value={values[f.name]} onChange={(v) => set(f.name, v)} max={f.max} min={f.min} />
              ) : f.type === "photos" ? (
                <PhotoField value={values[f.name]} onChange={(v) => set(f.name, v)} limit={f.limit || 1} />
              ) : (
                <TextInput
                  style={[styles.input, f.type === "multiline" && styles.multiline]}
                  value={String(values[f.name] ?? "")}
                  onChangeText={(v) => set(f.name, v)}
                  placeholder={f.placeholder}
                  placeholderTextColor={colors.muted}
                  multiline={f.type === "multiline"}
                  accessibilityLabel={f.label}
                  {...(f.type === "number" ? NUMERIC : null)}
                />
              )}
              {f.hint ? <Muted>{f.hint}</Muted> : null}
            </View>
          ))}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Button title={busy ? "Saving…" : submitLabel} onPress={submit} disabled={busy} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 14, gap: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24, backgroundColor: colors.bg },
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  body: { fontSize: 15, color: colors.text },
  strong: { fontSize: 15, fontWeight: "600", color: colors.text },
  empty: { textAlign: "center", color: colors.muted, paddingVertical: 14 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { flexGrow: 1, flexBasis: "45%", backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 4 },
  statValue: { fontSize: 21, fontWeight: "700", color: colors.text },
  badge: { alignSelf: "flex-start", fontSize: 12, fontWeight: "600", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20, overflow: "hidden" },
  line: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  grow: { flex: 1, gap: 2 },
  right: { alignItems: "flex-end", gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: "transparent" },
  primary: { backgroundColor: colors.blue },
  secondary: { backgroundColor: "#fff", borderColor: "#cbd5e1" },
  danger: { backgroundColor: colors.error },
  small: { minHeight: 36, paddingHorizontal: 12 },
  pressed: { opacity: 0.6 },
  buttonText: { fontSize: 15, fontWeight: "600" },
  smallText: { fontSize: 13 },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: "#cbd5e1", backgroundColor: "#fff", justifyContent: "center" },
  chipOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  chipText: { fontSize: 13, color: colors.text },
  chipTextOn: { color: "#fff", fontWeight: "600" },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  input: { minHeight: 46, borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 10, backgroundColor: "#fff", paddingHorizontal: 12, justifyContent: "center", fontSize: 16, color: colors.text },
  multiline: { minHeight: 100, textAlignVertical: "top", paddingTop: 10 },
  errorText: { color: colors.error, backgroundColor: "#fef2f2", borderRadius: 8, padding: 10 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetTitle: { flex: 1, fontSize: 18, fontWeight: "700", color: colors.text },
  thumb: { width: 88, height: 88, borderRadius: 8 },
  remove: { position: "absolute", top: 4, right: 4, backgroundColor: "rgba(15,23,42,0.75)", borderRadius: 10, padding: 2 },
});
