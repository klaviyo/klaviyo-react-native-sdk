import { Text, TextInput, View } from 'react-native';

import { useForms } from '../hooks/useForms';
import { styles } from '../Styles';
import { colors } from '../theme';
import { ActionButton } from '../components/ActionButton';
import { ConsentToggle } from '../components/ConsentToggle';
import { ProfileTextField } from '../components/ProfileTextField';
import { FormLifecycleEventsModal } from '../components/FormLifecycleEventsModal';
import { ToggleButtons } from '../components/ToggleButtons';

export function FormsSection() {
  const forms = useForms();

  return (
    <View style={styles.section}>
      <ToggleButtons
        leftLabel="Register"
        rightLabel="Unregister"
        leftTestID="forms_register_button"
        rightTestID="forms_unregister_button"
        leftAccessibilityLabel="Register for in-app forms"
        rightAccessibilityLabel="Unregister from in-app forms"
        isLeftActive={forms.formsRegistered}
        onLeftPress={forms.handleRegisterForms}
        onRightPress={forms.handleUnregisterForms}
        leftDisabled={forms.formsRegistered || forms.formsFailed}
        rightDisabled={!forms.formsRegistered && !forms.formsFailed}
      />
      <ConsentToggle
        label="Forms preview"
        testID="forms_preview_switch"
        value={forms.formsPreviewEnabled}
        onValueChange={forms.handleFormsPreviewEnabledChange}
      />
      {forms.formsPreviewEnabled && (
        <ProfileTextField
          label="Forms preview token"
          testID="forms_preview_token"
          value={forms.formsPreviewToken}
          onChangeText={forms.setFormsPreviewToken}
          onSetPress={forms.handleApplyFormsPreviewToken}
          placeholder="Paste a token from Preview on device"
        />
      )}
      {forms.formsRegistered && <Text>Registration requested</Text>}
      {forms.formsFailed && (
        <>
          <Text>Forms initialization failed</Text>
          <ActionButton
            title={`Retry (${forms.retriesRemaining} remaining)`}
            testID="forms_retry_button"
            onPress={forms.handleRetryForms}
            disabled={forms.retriesRemaining === 0}
            withTopSpacing
          />
        </>
      )}
      <View style={styles.profileFieldContainer}>
        <Text style={styles.profileFieldLabel}>Form ID</Text>
        <View style={styles.profileFieldRow}>
          <TextInput
            style={styles.profileFieldInput}
            accessibilityLabel="Form ID"
            testID="forms_manual_open_id_input"
            placeholder="Enter a form ID"
            placeholderTextColor={colors.placeholderText}
            value={forms.formId}
            onChangeText={forms.setFormId}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      </View>
      <ActionButton
        title="Open Form"
        testID="forms_manual_open_button"
        onPress={forms.handleOpenForm}
        disabled={!forms.formId.trim()}
      />
      <ActionButton
        title={`Show Lifecycle Events (${forms.lifecycleEvents.length})`}
        testID="forms_show_lifecycle_events_button"
        onPress={forms.handleShowEventsModal}
        withTopSpacing
      />
      <FormLifecycleEventsModal
        visible={forms.eventsModalVisible}
        events={forms.lifecycleEvents}
        onClose={forms.handleCloseEventsModal}
        onClear={forms.handleClearEvents}
      />
    </View>
  );
}
