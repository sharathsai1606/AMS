// Protected downloads and camera photos.
import { Alert } from "react-native";
import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as Sharing from "expo-sharing";
import { API_URL, authHeaders, errorMessage } from "./api";

/** Downloads a file the signed-in member may see, then offers to open or send it. */
export const openFile = async (path, name, params = {}) => {
  try {
    const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    const target = new File(Paths.cache, name.replace(/[^\w.-]+/g, "_"));
    await File.downloadFileAsync(`${API_URL}${path}${query ? `?${query}` : ""}`, target, { headers: authHeaders(), idempotent: true });
    await Sharing.shareAsync(target.uri);
  } catch (error) {
    Alert.alert("Could not open the file", errorMessage(error));
  }
};

const EDGE = 2000; // pixels: a photographed bill stays readable and well under the upload limit

const prepare = async (asset, index) => {
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > EDGE) {
    context.resize(asset.width >= asset.height ? { width: EDGE } : { height: EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, name: `photo-${Date.now()}-${index}.jpg`, type: "image/jpeg" };
};

/** Takes or picks photos. Returns [] when the member cancels. */
export const pickPhotos = async ({ camera, limit = 1 }) => {
  if (camera) {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera is not allowed", "Allow the camera in the phone's settings, or choose a photo instead.");
      return [];
    }
  }
  const options = { mediaTypes: ["images"], quality: 1, allowsMultipleSelection: !camera && limit > 1, selectionLimit: limit };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return [];
  return Promise.all(result.assets.slice(0, limit).map(prepare));
};
