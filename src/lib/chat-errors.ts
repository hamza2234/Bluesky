import {isNetworkError} from '#/lib/strings/errors'
import {getErrorName} from '#/lib/xrpc-error'

/**
 * أخطاء تعني «لا يسمح هذا الحساب بالرسائل منك الآن» — تُعرض كتنبيه عادي
 * (info) لا كخطأ أحمر، لأنها ليست عطلًا في التطبيق.
 */
export function isChatPermissionError(error: unknown): boolean {
  switch (getErrorName(error)) {
    case 'NotFollowedBySender':
    case 'MessagesDisabled':
    case 'ChatDisabled':
      return true
    default:
      return false
  }
}

/**
 * رسالة عربية واضحة لأخطاء بدء المحادثة، بدل «حدث خطأ ما» الغامض.
 * يعيد null حين لا يكون الخطأ معروفًا حتى يبقى النص الافتراضي.
 */
export function chatErrorMessage(error: unknown): string | null {
  if (isNetworkError(error)) {
    return 'تعذر الاتصال بالشبكة. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.'
  }
  switch (getErrorName(error)) {
    case 'NotFollowedBySender':
      return 'لا يمكن بدء المحادثة: هذا الحساب لا يستقبل الرسائل إلا من حسابات يتابعها. يحتاج أن يتابعك أولًا لتصبح المراسلة ممكنة.'
    case 'BlockedActor':
    case 'BlockedByActor':
      return 'لا يمكن إرسال رسالة: هذا المستخدم حظرك.'
    case 'MessagesDisabled':
    case 'ChatDisabled':
      return 'هذا المستخدم أوقف استقبال الرسائل.'
    case 'AccountSuspended':
      return 'الحساب المعلّق لا يستطيع المشاركة في المحادثات.'
    case 'RecipientNotFound':
      return 'تعذر العثور على هذا المستخدم.'
    case 'ConvoNotFound':
      return 'المحادثة غير موجودة أو تم حذفها.'
    case 'IncompatibleConvo':
    case 'InvalidConvo':
      return 'لا يمكن فتح هذه المحادثة.'
    default:
      return null
  }
}
