import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
export type IconState = { supported: boolean; name: string };
interface AppearanceModule {
  getIconAsync(): Promise<IconState>;
  setIconAsync(name: string): Promise<string>;
}
const native =
  Platform.OS === "ios"
    ? requireOptionalNativeModule<AppearanceModule>("MyDailyAppearance")
    : null;
export const appIcons = [
  {
    name: "default",
    label: "默认图标",
    image: require("../../assets/icon.png"),
  },
  {
    name: "Photo01",
    label: "图标 01",
    image: require("../../assets/app-icons/photo01.png"),
  },
  {
    name: "Photo02",
    label: "图标 02",
    image: require("../../assets/app-icons/photo02.png"),
  },
  {
    name: "Photo03",
    label: "图标 03",
    image: require("../../assets/app-icons/photo03.png"),
  },
  {
    name: "Photo04",
    label: "图标 04",
    image: require("../../assets/app-icons/photo04.png"),
  },
  {
    name: "Photo05",
    label: "图标 05",
    image: require("../../assets/app-icons/photo05.png"),
  },
  {
    name: "Photo06",
    label: "图标 06",
    image: require("../../assets/app-icons/photo06.png"),
  },
  {
    name: "Photo07",
    label: "图标 07",
    image: require("../../assets/app-icons/photo07.png"),
  },
  {
    name: "Photo08",
    label: "图标 08",
    image: require("../../assets/app-icons/photo08.png"),
  },
  {
    name: "Photo09",
    label: "图标 09",
    image: require("../../assets/app-icons/photo09.png"),
  },
  {
    name: "Photo10",
    label: "图标 10",
    image: require("../../assets/app-icons/photo10.png"),
  },
  {
    name: "Photo11",
    label: "图标 11",
    image: require("../../assets/app-icons/photo11.png"),
  },
] as const;
export async function readAppIcon(): Promise<IconState> {
  return native ? native.getIconAsync() : { supported: false, name: "default" };
}
export async function changeAppIcon(name: string) {
  if (!appIcons.some((icon) => icon.name === name)) throw new Error("未知图标");
  if (!native) throw new Error("请安装包含图标切换功能的独立 iOS 包");
  return native.setIconAsync(name);
}
