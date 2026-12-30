/** 页面模板子区域的确定 testID：未给主 testID 时保持 undefined。 */
export function subTestID(testID: string | undefined, suffix: string): string | undefined {
  return testID === undefined ? undefined : `${testID}${suffix}`;
}
