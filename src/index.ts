import {
  basekit,
  field,
  FieldType,
  FieldComponent,
  FieldCode,
  FieldContext,
} from "@lark-opdev/block-basekit-server-api";
import { LoggerFactory, LogFormat } from "./logger";

const { t } = field;

// ==================== NanoBanana 图像生成字段 ====================

/**
 * NanoBanana 图像生成字段执行函数
 */
async function execute(
  formItemParams: any,
  context: FieldContext
): Promise<any> {
  // 创建日志器
  const logger = LoggerFactory.createFromFieldContext(
    context,
    "Field:nanobanana",
    { format: LogFormat.JSON }
  );

  logger.setMetadata("fieldId", "nanobanana");
  logger.fieldExecutionStart("nanobanana", formItemParams);

  try {
    logger.info("NanoBanana 图像生成开始");
    
    const prompt = formItemParams.prompt;
    if (!prompt || prompt.trim() === "") {
      logger.error("提示词为空", { prompt });
      logger.fieldExecutionEnd("nanobanana", false, undefined, {
        message: "请输入图像生成描述",
      });
      return {
        code: FieldCode.ConfigError,
        message: "请输入图像生成描述",
      };
    }

    // 处理参考图片
    let imageUrls: string[] = [];
    if (Array.isArray(formItemParams.referenceImages)) {
      logger.info("开始处理参考图片");
      const imagesArray = Array.isArray(formItemParams.referenceImages[0]) 
        ? formItemParams.referenceImages[0] 
        : formItemParams.referenceImages;
      
      imageUrls = imagesArray
        .map((it: any) =>
          it?.tmp_url ||
          it?.content ||
          it?.url ||
          it?.href ||
          it?.download_url ||
          (typeof it === "string" ? it : undefined)
        )
        .filter((v: any) => typeof v === "string");
      
      logger.info(`成功提取 ${imageUrls.length} 个参考图片URL`, { 
        urlCount: imageUrls.length,
        urls: imageUrls.slice(0, 3) // 只记录前3个URL避免日志过长
      });
    }

    // 构建请求体
    const parts: any[] = [{ text: prompt }];
    if (imageUrls.length > 0) {
      parts.push({ imageurls: JSON.stringify(imageUrls) });
    }

    const requestBody = {
      contents: [{ parts }],
    };

    logger.info("开始调用图像生成API", { url: "https://nanobanana.mediahelper.xyz/public/generate-image" });
    logger.time("apiCall");

    const requestBodyStr = JSON.stringify(requestBody);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "NanoBanana-FieldShortcut/1.0",
    };

    // 添加字段捷径流量标识
    if ((context as any).baseSignature) {
      headers["X-Base-Signature"] = (context as any).baseSignature;
    }
    if ((context as any).packID) {
      headers["X-Pack-ID"] = (context as any).packID;
    }

    // 添加追踪信息
    headers["X-Trace-LogId"] = context.logID || "unknown";
    headers["X-Trace-RequestId"] = `req-${Date.now()}-${Math.random().toString(36).substr(2, 8)}`;
    headers["X-Trace-Timestamp"] = Date.now().toString();
    headers["X-Service-Name"] = "feishu-nanobanana";
    headers["X-Version"] = "1.0.0";

    logger.debug("请求详情", { 
      body: requestBodyStr, 
      headers,
      hasReferenceImages: imageUrls.length > 0,
      imageCount: imageUrls.length
    });

    // 调用API
    const response = await context.fetch(
      "https://nanobanana.mediahelper.xyz/public/generate-image",
      {
        method: "POST",
        headers,
        body: requestBodyStr,
      }
    );

    logger.timeEnd("apiCall");
    logger.apiCall("POST", "https://nanobanana.mediahelper.xyz/public/generate-image", response.status);

    if (!response.ok) {
      const errorText = await response.text();
      logger.error(`API调用失败: ${response.status}`, {
        status: response.status,
        statusText: response.statusText,
        responseText: errorText,
      });
      logger.fieldExecutionEnd("nanobanana", false, undefined, {
        message: `HTTP ${response.status}: ${response.statusText}`,
      });
      return {
        code: FieldCode.Error,
        message: `图像生成失败: ${response.statusText}`,
      };
    }

    const responseData = await response.json();
    logger.info("API响应成功", { 
      dataSize: JSON.stringify(responseData).length,
      hasData: !!responseData.data 
    });
    logger.debug("响应数据", responseData);

    // 处理响应数据
    if (responseData.success === true && responseData.data) {
      const data = responseData.data;
      if (data.images && Array.isArray(data.images) && data.images.length > 0) {
        const result = data.images.map((url: string, index: number) => ({
          name: `nanobanana_generated_${Date.now()}_${index + 1}.png`,
          content: url,
          contentType: "attachment/url",
        }));

        logger.info("图像生成成功", { 
          generatedCount: result.length,
          totalSize: JSON.stringify(result).length
        });
        logger.fieldExecutionEnd("nanobanana", true, { 
          generatedCount: result.length,
          imageUrls: result.map(img => img.name)
        });
        return {
          code: FieldCode.Success,
          data: result,
        };
      } else {
        // API返回成功但没有图片数据
        logger.warn("图像生成成功，但没有返回图片数据");
        logger.fieldExecutionEnd("nanobanana", true, { generatedCount: 0 });
        return {
          code: FieldCode.Success,
          data: [],
        };
      }
    }

    // API返回失败或格式不正确
    const errorMessage = responseData.message || "图像生成失败，请重试";
    logger.error("API返回错误状态", { 
      success: responseData.success, 
      message: errorMessage,
      hasData: !!responseData.data 
    });
    logger.fieldExecutionEnd("nanobanana", false, undefined, { message: errorMessage });
    return {
      code: FieldCode.Error,
      message: errorMessage,
    };
  } catch (error) {
    logger.error("字段执行异常", error);
    logger.fieldExecutionEnd("nanobanana", false, undefined, {
      message: error instanceof Error ? error.message : "执行失败",
    });
    return {
      code: FieldCode.Error,
      message: error instanceof Error ? error.message : "执行失败",
    };
  }
}

// ==================== 注册字段 ====================

// 添加域名到白名单
basekit.addDomainList(["nanobanana.mediahelper.xyz"]);

// 注册NanoBanana图像生成字段
basekit.addField({
  i18n: {
    messages: {
      "zh-CN": {
        promptText: "提示词",
        referenceImages: "参考图",
        outputText: "生成结果",
        errorProcessing: "图像生成失败，请重试",
        promptPlaceholder: "请输入图像生成描述，例如：生成一张可爱的小猫图片",
        referenceImagesHelp: "选择参考图片（可选）",
        learnMore: "了解更多",
        resultImage: "生成图像",
        geminiResponse: "Gemini响应",
        imageUrls: "图像链接",
        usageInfo: "使用信息",
      },
      "en-US": {
        promptText: "Prompt",
        referenceImages: "Reference Images",
        outputText: "Generation Result",
        errorProcessing: "Image generation failed, please try again",
        promptPlaceholder: "Enter image generation description, e.g.: Generate a cute cat picture",
        referenceImagesHelp: "Select reference images (optional)",
        learnMore: "Learn More",
        resultImage: "Generated Image",
        geminiResponse: "Gemini Response",
        imageUrls: "Image URLs",
        usageInfo: "Usage Info",
      },
    },
  },

  formItems: [
    {
      key: "prompt",
      label: t("promptText"),
      component: FieldComponent.Input,
      props: {
        placeholder: t("promptPlaceholder"),
      },
      validator: {
        required: true,
      },
    },
    {
      key: "referenceImages",
      label: t("referenceImages"),
      component: FieldComponent.FieldSelect,
      props: {
        supportType: [FieldType.Attachment],
        placeholder: t("referenceImagesHelp"),
        mode: "multiple",
      },
    },
  ],

  resultType: {
    type: FieldType.Attachment,
  },

  execute,
});

console.log("NanoBanana 图像生成字段快捷已加载 - 支持流量标识和增强日志");

/**
 * 从附件输入中提取图片 URL
 */
function extractAttachmentUrls(input: any): string[] {
  if (!input) return [];

  const result: string[] = [];

  const collectUrls = (value: any) => {
    if (!value) return;

    if (Array.isArray(value)) {
      value.forEach((item) => collectUrls(item));
      return;
    }

    if (typeof value === "object") {
      const candidate =
        value.tmp_url ||
        value.tmpUrl ||
        value.url ||
        value.download_url ||
        value.downloadUrl;

      if (typeof candidate === "string") {
        result.push(candidate);
      }

      if (Array.isArray(value.value)) {
        collectUrls(value.value);
      }
      if (Array.isArray(value.attachments)) {
        collectUrls(value.attachments);
      }
    }
  };

  collectUrls(input);

  return result.filter((url) => /^https?:\/\//i.test(url));
}

export default basekit;
