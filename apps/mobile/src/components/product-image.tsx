import { Image } from 'expo-image';
import { PackageIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { productImageUrl } from '@/features/products/images';
import { cn } from '@/lib/utils';

/**
 * Product photo at a fixed square size, with a neutral placeholder when the catalog has none yet.
 * Cached on disk by expo-image, so lists scroll without refetching.
 */
export function ProductImage({
  path,
  size = 44,
  className,
}: {
  path: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const url = productImageUrl(path);
  const radius = Math.round(size * 0.22);
  if (!url) {
    return (
      <View
        className={cn('items-center justify-center bg-secondary', className)}
        style={{ width: size, height: size, borderRadius: radius }}
        accessibilityElementsHidden>
        <Icon as={PackageIcon} size={Math.round(size * 0.45)} className="text-muted-foreground" />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: url }}
      style={{ width: size, height: size, borderRadius: radius }}
      contentFit="cover"
      transition={150}
      cachePolicy="disk"
      accessibilityIgnoresInvertColors
    />
  );
}
