import { WebView } from "react-native-webview";
import { useState, useEffect } from "react";
import { StyleSheet, ActivityIndicator, View, Text } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { Asset } from "expo-asset";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function PreviewForm() {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingStep, setLoadingStep] = useState("Initializing...");
  const [dataFromWebView, setDataFromWebView] = useState<string | null>(null);
  

  useEffect(() => {
    setupAndLoadAssets();
    displayData();
  }, []);
  if (dataFromWebView) {
    AsyncStorage.setItem('formData', dataFromWebView);
  }
  /** ---------------------------
   *  MAIN LOADING FLOW
   *  --------------------------*/
 
  const displayData = async () => {
    const value = await AsyncStorage.getItem('formData');
    if (value) {
      let parsedData;
      try {
        parsedData = JSON.parse(value);
      } catch {
        parsedData = {};
      }
      return (
        <View style={styles.container}>
          <Text>First Name : {parsedData.firstName ?? "N/A"}</Text>
        </View>
      );
    } else {
      console.log("No form data found in storage.");
    }
  }
  const setupAndLoadAssets = async () => {
    try {
      setLoading(true);
      // Reuse existing files if already copied
      if (await checkExistingFiles()) {
        await loadExistingAssets();
        return;
      }

      // Otherwise copy bundled assets (or create minimal versions)
      await copyAssetsToDocuments();
      await loadExistingAssets();
    } catch (error) {
      console.error("Error in setupAndLoadAssets:", error);
      setHtml(getFallbackHTML());
    } finally {
      setLoading(false);
      setLoadingStep("");
    }
  };

  /** ---------------------------
   *  CHECK EXISTING FILES
   *  --------------------------*/
  const checkExistingFiles = async () => {
    try {
      const htmlPath = `${FileSystem.documentDirectory}preview-form.html`;
      const jsPath = `${FileSystem.documentDirectory}f.js`;
      const cssPath = `${FileSystem.documentDirectory}formio.full.min.css`;

      const [htmlInfo, jsInfo, cssInfo] = await Promise.all([
        FileSystem.getInfoAsync(htmlPath),
        FileSystem.getInfoAsync(jsPath),
        FileSystem.getInfoAsync(cssPath),
      ]);

      return htmlInfo.exists && jsInfo.exists && cssInfo.exists;
    } catch {
      return false;
    }
  };

  /** ---------------------------
   *  COPY BUNDLED OR CREATE MINIMAL
   *  --------------------------*/
  const copyAssetsToDocuments = async () => {
    setLoadingStep("Copying assets to device...");
    try {
      await copyBundledAssets();
    } catch {
      console.log("Bundled assets not found, creating minimal versions...");
      await createMinimalAssets();
    }
  };

  const copyBundledAssets = async () => {
    const assets = [
      { require: require("@/assets/formio/preview-form.html"), filename: "preview-form.html" },
      { require: require("@/assets/formio/f.js"), filename: "f.js" },
      { require: require("@/assets/formio/formio.full.min.css"), filename: "formio.full.min.css" },
      { require: require("@/assets/formio/bootstrap-icons.css"), filename: "bootstrap-icons.css" },
      { require: require("@/assets/formio/main.css"), filename: "main.css" },
      { require: require("@/assets/formio/bootstrap.min.css"), filename: "bootstrap.min.css" },
      { require: require("@/assets/formio/syntax.css"), filename: "syntax.css" },
      { require: require("@/assets/formio/formio-fonts.css"), filename: "formio-fonts.css" },
      { require: require("@/assets/formio/formio.embed.css"), filename: "formio.embed.css" },
    ];

    for (const assetInfo of assets) {
      const asset = Asset.fromModule(assetInfo.require);
      await asset.downloadAsync();

      const destinationPath = `${FileSystem.documentDirectory}${assetInfo.filename}`;
      if (!asset.localUri) {
        throw new Error(`Asset localUri is null for ${assetInfo.filename}`);
      }

      await FileSystem.copyAsync({
        from: asset.localUri,
        to: destinationPath,
      });
    }
  };

  const createMinimalAssets = async () => {
    setLoadingStep("Creating minimal assets...");

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>Form Builder</title>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body>
  <div class="container">
    <h1>Form Preview</h1>
    <div id="builder"></div>
  </div>
</body>
</html>`;

    const cssContent = `
/* Minimal CSS */
body { font-family: sans-serif; background: #f5f7fa; padding: 20px; }
.container { max-width: 800px; margin: 0 auto; background: #fff; padding: 20px; border-radius: 8px; }
`;

    const jsContent = `console.log("Form.io placeholder JS loaded");`;

    await Promise.all([
      FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}preview-form.html`, htmlContent),
      FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}formio.full.min.css`, cssContent),
      FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}f.js`, jsContent),
    ]);
  };

  /** ---------------------------
   *  LOAD ASSETS AND INJECT CSS + JS
   *  --------------------------*/
  const loadExistingAssets = async () => {
    setLoadingStep("Loading form assets...");

    const htmlPath = `${FileSystem.documentDirectory}preview-form.html`;
    const jsPath = `${FileSystem.documentDirectory}f.js`;

    const cssPaths = [
      `${FileSystem.documentDirectory}formio.full.min.css`,
      `${FileSystem.documentDirectory}main.css`,
      `${FileSystem.documentDirectory}bootstrap.min.css`,
      `${FileSystem.documentDirectory}bootstrap-icons.css`,
      `${FileSystem.documentDirectory}formio-fonts.css`,
      `${FileSystem.documentDirectory}formio.embed.css`,
      `${FileSystem.documentDirectory}syntax.css`,
    ];

    // Read HTML + JS
    const [htmlContentRaw, jsContent] = await Promise.all([
      FileSystem.readAsStringAsync(htmlPath),
      FileSystem.readAsStringAsync(jsPath),
    ]);

    // Read CSS files safely
    const cssContents = await Promise.all(
      cssPaths.map(async (path) => {
        try {
          const info = await FileSystem.getInfoAsync(path);
          return info.exists ? await FileSystem.readAsStringAsync(path) : "";
        } catch {
          return "";
        }
      })
    );
    const combinedCssContent = cssContents.join("\n");

    // Inject CSS + JS
    const finalHtml = htmlContentRaw
      .replace("</head>", `<style>${combinedCssContent}</style></head>`)
      .replace("</body>", `<script>${jsContent}</script></body>`);

    setHtml(finalHtml);
  };

  /** ---------------------------
   *  FALLBACK HTML
   *  --------------------------*/
  const getFallbackHTML = () => `
    <!DOCTYPE html>
    <html>
    <head><meta charset="UTF-8"><title>Form Preview</title></head>
    <body><h3>⚠️ Unable to load form assets</h3></body>
    </html>
  `;

  /** ---------------------------
   *  RENDER
   *  --------------------------*/
  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#0066cc" />
        <Text style={styles.loadingText}>{loadingStep}</Text>
      </View>
    );
  }

  return (
    <WebView
      originWhitelist={["*"]}
      source={{ html: html || getFallbackHTML() }}
      style={styles.container}
      javaScriptEnabled
      domStorageEnabled
      startInLoadingState
      renderLoading={() => (
        <View style={[styles.container, styles.centered]}>
          <ActivityIndicator size="large" color="#0066cc" />
          <Text style={styles.loadingText}>Rendering form...</Text>
        </View>
      )}
      onError={(e) => console.error("WebView error: ", e.nativeEvent)}
      onMessage={(event) =>{
        console.log("Message from WebView:", event.nativeEvent.data);
        setDataFromWebView(event.nativeEvent.data);
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  centered: { justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 15, color: "#666", fontSize: 16, textAlign: "center" },
});
