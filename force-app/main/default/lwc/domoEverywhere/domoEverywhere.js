import { LightningElement, wire, api } from 'lwc';
import { getRecord } from 'lightning/uiRecordApi';
import fetchToken from '@salesforce/apex/domoEmbedComponent.fetchToken';

export default class DomoEverywhere extends LightningElement {

    @api embedType;
    @api embedId;
    @api frameHeight;
    @api filterColumn; // Domo column to filter on (e.g., 'Id', 'Account.Id')
    @api filterValueField; // Salesforce field API name to get filter value from (e.g., 'Id', 'AccountId')

    // recordId is automatically available on record pages
    @api recordId;

    filterValue;

    get actionURL() {
        var ret = "https://public.domo.com/";
        if(this.embedType=="card"){
            ret+= "cards";
        }
        else{
            ret+= "embed/pages";
        }
        ret+= "/" + this.embedId;
        return ret;
    }

    // Build the field path for getRecord
    // If filterValueField includes '.', use it as-is (e.g., "Account.Id")
    // Otherwise, construct it with the current object API name
    get recordFields() {
        if (!this.filterValueField || !this.recordId) {
            return [];
        }
        
        // If field already includes object (e.g., "Account.Id"), use as-is
        if (this.filterValueField.includes('.')) {
            return [this.filterValueField];
        }
        
        // For fields on the current record, try to get object API name from URL
        // This works when the component is on a record page
        if (this.recordId && window.location) {
            const pathMatch = window.location.pathname.match(/\/lightning\/r\/([^\/]+)\//);
            if (pathMatch && pathMatch[1]) {
                const objectApiName = pathMatch[1];
                return [objectApiName + '.' + this.filterValueField];
            }
        }
        
        // Fallback: return just the field name (will work if it's a direct field on the record)
        // User should provide full field path like "Account.Id" for relationship fields
        return [this.filterValueField];
    }

    // Wire adapter to get record field value
    @wire(getRecord, { 
        recordId: '$recordId', 
        fields: '$recordFields'
    })
    wiredRecord({ error, data }) {
        if (data && this.filterValueField) {
            try {
                // Determine the field path
                const fieldPath = this.filterValueField.includes('.') 
                    ? this.filterValueField 
                    : this.filterValueField;
                
                const fieldParts = fieldPath.split('.');
                let fieldData = data.fields;
                
                // Navigate through the field path
                for (let i = 0; i < fieldParts.length; i++) {
                    if (fieldData && fieldData[fieldParts[i]]) {
                        fieldData = fieldData[fieldParts[i]];
                    } else {
                        fieldData = null;
                        break;
                    }
                }
                
                // Extract the value
                if (fieldData) {
                    this.filterValue = fieldData.value !== undefined ? String(fieldData.value) : String(fieldData);
                } else {
                    this.filterValue = null;
                }
            } catch (e) {
                console.error('Error extracting field value:', e);
                this.filterValue = null;
            }
        } else if (error) {
            console.error('Error loading record:', error);
            this.filterValue = null;
        }
    }

    // Wire adapter for fetching token with filter parameters
    @wire(fetchToken, { 
        embed_type: '$embedType', 
        embed_id: '$embedId',
        filter_column: '$filterColumn',
        filter_value: '$filterValue'
    })
    embedToken;

    get isLoading() {
        return !this.embedToken || (!this.embedToken.data && !this.embedToken.error);
    }

    get hasError() {
        return this.embedToken && this.embedToken.error;
    }

    get errorMessage() {
        if (this.embedToken && this.embedToken.error) {
            return this.embedToken.error.body ? this.embedToken.error.body.message : 'An error occurred while loading the content.';
        }
        return '';
    }

    renderedCallback() {
        // Submit form whenever embedId is available (similar to original behavior)
        // This allows the form to resubmit when record changes
        if (this.embedId != null) {
            const form = this.template.querySelector('form');
            if (form) {
                form.submit();
            }
        }
    }

}

