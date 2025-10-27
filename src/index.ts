import {
  basekit,
  field,
  FieldType,
  FieldComponent,
  FieldCode,
  FieldContext,
} from "@lark-opdev/block-basekit-server-api";

const { t } = field;

// ==================== NanoBanana 图像生成字段 ====================

/**
 * NanoBanana 图像生成字段执行函数
 */
async function execute(
  formItemParams: any,
  context: FieldContext
): Promise<any> {
  try {
    console.log(`[${context.logID}] NanoBanana 图像生成开始`);
    
    const prompt = formItemParams.prompt;
    if (!prompt || prompt.trim() === "") {
      return {
        code: FieldCode.ConfigError,
        message: "请输入图像生成描述",
      };
    }

    // 处理参考图片
    let imageUrls: string[] = [];
    if (Array.isArray(formItemParams.referenceImages)) {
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
    }

    // 构建请求体
    const parts: any[] = [{ text: prompt }];
    if (imageUrls.length > 0) {
      parts.push({ imageurls: JSON.stringify(imageUrls) });
    }

    const requestBody = {
      contents: [{ parts }],
    };

    console.log(`[${context.logID}] 调用API: https://nanobanana.mediahelper.xyz/public/generate-image`);

    // 调用API
    const response = await context.fetch(
      "https://nanobanana.mediahelper.xyz/public/generate-image",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "NanoBanana-FieldShortcut/1.0",
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[${context.logID}] API调用失败: ${response.status} ${response.statusText}`, errorText);
      return {
        code: FieldCode.Error,
        message: `图像生成失败: ${response.statusText}`,
      };
    }

    const responseData = await response.json();
    console.log(`[${context.logID}] API调用成功`);
    console.log(`[${context.logID}] 响应数据:`, JSON.stringify(responseData, null, 2));

    // 处理响应数据
    if (responseData.success === true && responseData.data) {
      const data = responseData.data;
      if (data.images && Array.isArray(data.images) && data.images.length > 0) {
        const result = data.images.map((url: string, index: number) => ({
          name: `nanobanana_generated_${Date.now()}_${index + 1}.png`,
          content: url,
          contentType: "attachment/url",
        }));

        console.log(`[${context.logID}] 图像生成成功，生成 ${result.length} 张图片`);
        return {
          code: FieldCode.Success,
          data: result,
        };
      } else {
        // API返回成功但没有图片数据
        console.log(`[${context.logID}] 图像生成成功，但没有返回图片数据`);
        return {
          code: FieldCode.Success,
          data: [],
        };
      }
    }

    // API返回失败或格式不正确
    const errorMessage = responseData.message || "图像生成失败，请重试";
    console.error(`[${context.logID}] 图像生成失败:`, errorMessage);
    return {
      code: FieldCode.Error,
      message: errorMessage,
    };
  } catch (error) {
    console.error(`[${context.logID}] 执行异常:`, error);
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

console.log("NanoBanana 图像生成字段加载成功");

export default basekit;
