import {Pressable, View} from 'react-native'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {Trans} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {useAutoplayDisabled, useSetAutoplayDisabled} from '#/state/preferences'
import {useSetThemePrefs, useThemePrefs} from '#/state/shell'
import {AppearanceToggleButtonGroup} from '#/screens/Settings/AppearanceSettings'
import * as SettingsList from '#/screens/Settings/components/SettingsList'
import {atoms as a, useAlf, useTheme} from '#/alf'
import {ACCENT_COLORS, type AccentColor} from '#/alf/accent'
import * as Toggle from '#/components/forms/Toggle'
import {Bubbles_Stroke2_Corner2_Rounded as BubblesIcon} from '#/components/icons/Bubbles'
import {ChainLink_Stroke2_Corner0_Rounded as LinkIcon} from '#/components/icons/ChainLink'
import {Check_Stroke2_Corner0_Rounded as CheckIcon} from '#/components/icons/Check'
import {ColorPalette_Stroke2_Corner0_Rounded as ColorPaletteIcon} from '#/components/icons/ColorPalette'
import {Image_Stroke2_Corner2_Rounded as ImageIcon} from '#/components/icons/Image'
import {Language_Stroke2_Corner2_Rounded as LanguageIcon} from '#/components/icons/Language'
import {Person_Stroke2_Corner0_Rounded as PersonIcon} from '#/components/icons/Person'
import {Play_Filled_Corner2_Rounded as PlayIcon} from '#/components/icons/Play'
import {SettingsGear2_Stroke2_Corner0_Rounded as SettingsIcon} from '#/components/icons/SettingsGear2'
import {TextSize_Stroke2_Corner0_Rounded as TextSizeIcon} from '#/components/icons/TextSize'
import {VideoClip_Stroke2_Corner0_Rounded as VideoIcon} from '#/components/icons/VideoClip'
import {Window_Stroke2_Corner2_Rounded as WindowIcon} from '#/components/icons/Window'
import * as Layout from '#/components/Layout'
import {Text} from '#/components/Typography'
import {
  type MediaPreference,
  useAccentColor,
  useChatLayout,
  useImmersiveScrolling,
  useMediaImages,
  useMediaProfilePictures,
  useMediaTranslationModels,
  useMediaUrlPreview,
  useMediaVideoPlayback,
  useNavigationLayout,
  useNoteLayout,
  usePostWidth,
  useUiStyle,
} from '#/storage/hooks/ui-preferences'

type Props = NativeStackScreenProps<
  CommonNavigatorParams,
  'UiPreferencesSettings'
>

const ACCENT_ORDER: AccentColor[] = [
  'purple',
  'blue',
  'green',
  'orange',
  'red',
  'pink',
]

export function UiPreferencesSettingsScreen({}: Props) {
  const {_} = useLingui()
  useSetTitle(_(msg`UI Preferences`))
  const t = useTheme()
  const {fonts} = useAlf()
  const {colorMode} = useThemePrefs()
  const {setColorMode} = useSetThemePrefs()

  const [accentColor, setAccentColor] = useAccentColor()
  const [noteLayout, setNoteLayout] = useNoteLayout()
  const [postWidth, setPostWidth] = usePostWidth()
  const [chatLayout, setChatLayout] = useChatLayout()
  const [uiStyle, setUiStyle] = useUiStyle()
  const [navigationLayout, setNavigationLayout] = useNavigationLayout()
  const [images, setImages] = useMediaImages()
  const [videoPlayback, setVideoPlayback] = useMediaVideoPlayback()
  const [urlPreview, setUrlPreview] = useMediaUrlPreview()
  const [profilePictures, setProfilePictures] = useMediaProfilePictures()
  const [translationModels, setTranslationModels] = useMediaTranslationModels()
  const [immersiveScrolling, setImmersiveScrolling] = useImmersiveScrolling()

  const autoplayDisabled = useAutoplayDisabled()
  const setAutoplayDisabled = useSetAutoplayDisabled()

  const mediaItems: {label: string; name: MediaPreference}[] = [
    {
      label: _(msg`Always`),
      name: 'always',
    },
    {
      label: _(msg`Wi-Fi only`),
      name: 'wifi',
    },
    {
      label: _(msg`Never`),
      name: 'never',
    },
  ]

  return (
    <Layout.Screen testID="uiPreferencesScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>
            <Trans>UI Preferences</Trans>
          </Layout.Header.TitleText>
        </Layout.Header.Content>
        <Layout.Header.Slot />
      </Layout.Header.Outer>
      <Layout.Content>
        <SettingsList.Container>
          <SectionHeaderText>
            <Trans>Appearance</Trans>
          </SectionHeaderText>
          <AppearanceToggleButtonGroup
            title={_(msg`Theme`)}
            description={_(msg`Choose the app's color scheme.`)}
            icon={SettingsIcon}
            items={[
              {label: _(msg`System`), name: 'system'},
              {label: _(msg`Light`), name: 'light'},
              {label: _(msg`Dark`), name: 'dark'},
            ]}
            value={colorMode}
            onChange={setColorMode}
          />

          <AccentColorGroup value={accentColor} onChange={setAccentColor} />

          <AppearanceToggleButtonGroup
            title={_(msg`Font family`)}
            description={_(msg`Choose the typeface used across the app.`)}
            icon={TextSizeIcon}
            items={[
              {label: _(msg`System`), name: 'system'},
              {label: _(msg`Theme`), name: 'theme'},
              {label: _(msg`Serif`), name: 'serif'},
              {label: _(msg`Monospace`), name: 'monospace'},
            ]}
            value={fonts.family}
            onChange={fonts.setFontFamily}
          />

          <AppearanceToggleButtonGroup
            title={_(msg`Font size`)}
            description={_(msg`Adjust the size of text throughout the app.`)}
            icon={TextSizeIcon}
            items={[
              {label: _(msg`Small`), name: '-1'},
              {label: _(msg`Normal`), name: '0'},
              {label: _(msg`Large`), name: '1'},
              {label: _(msg`Huge`), name: '2'},
            ]}
            value={fonts.scale}
            onChange={fonts.setFontScale}
          />

          <SectionHeaderText>
            <Trans>Media</Trans>
          </SectionHeaderText>
          <AppearanceToggleButtonGroup
            title={_(msg`Auto-load images and GIFs`)}
            description={_(
              msg`Choose when images and GIFs load automatically.`,
            )}
            icon={ImageIcon}
            items={mediaItems}
            value={images}
            onChange={setImages}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Video playback`)}
            description={_(msg`Choose when videos are allowed to play.`)}
            icon={VideoIcon}
            items={mediaItems}
            value={videoPlayback}
            onChange={setVideoPlayback}
          />
          <Toggle.Item
            name="autoplay_videos"
            label={_(msg`Autoplay videos`)}
            value={!autoplayDisabled}
            onChange={value => setAutoplayDisabled(!value)}>
            <SettingsList.Item>
              <SettingsList.ItemIcon icon={PlayIcon} />
              <SettingsList.ItemText>
                <Trans>Autoplay videos</Trans>
              </SettingsList.ItemText>
              <Toggle.Platform />
            </SettingsList.Item>
          </Toggle.Item>
          <AppearanceToggleButtonGroup
            title={_(msg`URL previews`)}
            description={_(msg`Show a preview card for links in posts.`)}
            icon={LinkIcon}
            items={mediaItems}
            value={urlPreview}
            onChange={setUrlPreview}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Profile pictures`)}
            description={_(msg`Choose when profile pictures are shown.`)}
            icon={PersonIcon}
            items={mediaItems}
            value={profilePictures}
            onChange={setProfilePictures}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Translation models`)}
            description={_(msg`Choose when translation models are downloaded.`)}
            icon={LanguageIcon}
            items={mediaItems}
            value={translationModels}
            onChange={setTranslationModels}
          />

          <SectionHeaderText>
            <Trans>General</Trans>
          </SectionHeaderText>
          <SettingsList.LinkItem
            to="/settings/language"
            label={_(msg`Language`)}>
            <SettingsList.ItemIcon icon={LanguageIcon} />
            <SettingsList.ItemText>
              <Trans>Language</Trans>
            </SettingsList.ItemText>
          </SettingsList.LinkItem>
          <AppearanceToggleButtonGroup
            title={_(msg`UI style`)}
            description={_(msg`Choose how much of the interface is shown.`)}
            icon={SettingsIcon}
            items={[
              {label: _(msg`Complete`), name: 'complete'},
              {label: _(msg`Simplified`), name: 'simplified'},
              {label: _(msg`Performance`), name: 'performance'},
            ]}
            value={uiStyle}
            onChange={setUiStyle}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Post layout`)}
            description={_(msg`Choose how posts are arranged in feeds.`)}
            icon={BubblesIcon}
            items={[
              {label: _(msg`Author column`), name: 'author_column'},
              {label: _(msg`Full width`), name: 'full_width'},
              {label: _(msg`Edge to edge`), name: 'edge_to_edge'},
            ]}
            value={noteLayout}
            onChange={setNoteLayout}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Post width`)}
            description={_(msg`Choose how wide posts appear on screen.`)}
            icon={WindowIcon}
            items={[
              {label: _(msg`Narrow`), name: 'narrow'},
              {label: _(msg`Standard`), name: 'standard'},
              {label: _(msg`Wide`), name: 'wide'},
              {label: _(msg`Full`), name: 'full'},
            ]}
            value={postWidth}
            onChange={setPostWidth}
          />
          <AppearanceToggleButtonGroup
            title={_(msg`Chat layout`)}
            description={_(msg`Choose how conversations are displayed.`)}
            icon={BubblesIcon}
            items={[
              {label: _(msg`Bubbles`), name: 'bubbles'},
              {label: _(msg`Compact`), name: 'compact'},
              {label: _(msg`Open layout`), name: 'open'},
            ]}
            value={chatLayout}
            onChange={setChatLayout}
          />
          <Toggle.Item
            name="immersive_scrolling"
            label={_(msg`Immersive scrolling`)}
            value={immersiveScrolling}
            onChange={setImmersiveScrolling}>
            <SettingsList.Item>
              <SettingsList.ItemIcon icon={WindowIcon} />
              <SettingsList.ItemText>
                <Trans>Immersive scrolling</Trans>
              </SettingsList.ItemText>
              <Toggle.Platform />
            </SettingsList.Item>
          </Toggle.Item>
          <AppearanceToggleButtonGroup
            title={_(msg`Navigation layout`)}
            description={_(msg`Choose how screens are arranged.`)}
            icon={WindowIcon}
            items={[
              {label: _(msg`Stack`), name: 'stack'},
              {label: _(msg`Deck`), name: 'deck'},
              {label: _(msg`Tabs`), name: 'tabs'},
              {label: _(msg`Windows`), name: 'windows'},
            ]}
            value={navigationLayout}
            onChange={setNavigationLayout}
          />

          <View style={[a.py_xl]} />
          <Text
            style={[
              a.px_xl,
              a.pb_xl,
              a.text_sm,
              a.leading_snug,
              t.atoms.text_contrast_medium,
            ]}>
            <Trans>
              Preferences are saved on this device and apply immediately.
            </Trans>
          </Text>
        </SettingsList.Container>
      </Layout.Content>
    </Layout.Screen>
  )
}

function SectionHeaderText({children}: {children: React.ReactNode}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.px_xl,
        a.pt_xl,
        a.pb_xs,
        a.text_sm,
        a.font_bold,
        {textTransform: 'uppercase'},
        t.atoms.text_contrast_medium,
      ]}>
      {children}
    </Text>
  )
}

function AccentColorGroup({
  value,
  onChange,
}: {
  value: AccentColor
  onChange: (value: AccentColor) => void
}) {
  const t = useTheme()
  const {_} = useLingui()
  const accentLabels: Record<AccentColor, string> = {
    purple: _(msg`Purple`),
    blue: _(msg`Blue`),
    green: _(msg`Green`),
    orange: _(msg`Orange`),
    red: _(msg`Red`),
    pink: _(msg`Pink`),
  }
  return (
    <SettingsList.Group contentContainerStyle={[a.gap_sm]} iconInset={false}>
      <SettingsList.ItemIcon icon={ColorPaletteIcon} />
      <SettingsList.ItemText>
        <Trans>Accent color</Trans>
      </SettingsList.ItemText>
      <View style={[a.flex_row, a.gap_md, a.pt_xs, a.pb_xs]}>
        {ACCENT_ORDER.map(accent => {
          const selected = accent === value
          return (
            <Pressable
              key={accent}
              accessibilityRole="button"
              accessibilityLabel={accentLabels[accent]}
              accessibilityHint=""
              accessibilityState={{selected}}
              onPress={() => onChange(accent)}
              style={[
                {
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: ACCENT_COLORS[accent],
                  borderWidth: 3,
                  borderColor: selected
                    ? t.palette.contrast_900
                    : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
              ]}>
              {selected && (
                <CheckIcon width={16} height={16} style={{color: '#fff'}} />
              )}
            </Pressable>
          )
        })}
      </View>
    </SettingsList.Group>
  )
}
