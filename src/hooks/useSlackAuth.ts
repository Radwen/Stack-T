
import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
    emitIntegrationConnectionChanged,
    subscribeIntegrationConnectionChanges,
} from "@/lib/integration-events";
import {
    deleteIntegrationCredential,
    getStoredIntegrationCredentialStatus,
    storeIntegrationCredential,
} from "@/lib/integrationCredentials";

export interface SlackUser {
    id: string;
    email?: string;
    name: string;
    avatar?: string;
    jobTitle?: string;
    status?: string; // admin, owner, member
    isAdmin: boolean;
    isActive: boolean;
    tz?: string;
    phone?: string;
    isCurrentUser?: boolean; // Inferred
}

export interface SlackWorkspaceInfo {
    name: string;
    totalMembers: number;
    admins: number;
}

export function useSlackAuth() {
    const [isConnecting, setIsConnecting] = useState(false);
    const [isLoadingUsers, setIsLoadingUsers] = useState(false);
    const [slackUsers, setSlackUsers] = useState<SlackUser[]>([]);
    const [workspaceInfo, setWorkspaceInfo] = useState<SlackWorkspaceInfo | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isDisconnecting, setIsDisconnecting] = useState(false);
    const [isInvitingUser, setIsInvitingUser] = useState(false);
    const [isDeletingUser, setIsDeletingUser] = useState(false);

    // Simplified hasToken check for UI state
    const [hasToken, setHasToken] = useState(false);

    const refreshSlackConnection = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
            setHasToken(false);
            return false;
        }

        const nextHasToken = await getStoredIntegrationCredentialStatus("slack");
        setHasToken(nextHasToken);
        return nextHasToken;
    }, []);

    useEffect(() => {
        void refreshSlackConnection();

        const unsubscribeConnectionChanges = subscribeIntegrationConnectionChanges("slack", () => {
            void refreshSlackConnection();
        });

        return () => {
            unsubscribeConnectionChanges();
        };
    }, [refreshSlackConnection]);

    const connectSlack = async () => {
        setIsConnecting(true);
        setError(null);

        const returnUrl = encodeURIComponent(window.location.href);
        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/slack-oauth?return_url=${returnUrl}`;
        window.location.href = url;
    };

    // Handle Token from URL (Callback) on mount
    useEffect(() => {
        const handleCallback = async () => {
            const params = new URLSearchParams(window.location.search);
            const token = params.get("slack_token");
            const errorParam = params.get("error");
            const workspaceName = params.get("slack_workspace_name");

            if (token) {
                await storeIntegrationCredential("slack", token);

                setHasToken(true);
                if (workspaceName) {
                    setWorkspaceInfo({
                        name: workspaceName,
                        totalMembers: 0,
                        admins: 0,
                    });
                }
                emitIntegrationConnectionChanged("slack");
                setSlackUsers([]); // Force refresh state
                toast.success("Slack connecté avec succès !");

                // Clean URL without reloading
                const url = new URL(window.location.href);
                url.searchParams.delete("slack_token");
                url.searchParams.delete("slack_workspace_name");
                window.history.replaceState({}, "", url.toString());
            } else if (errorParam) {
                toast.error(`Erreur Slack : ${errorParam}`);
                // Clean URL
                const url = new URL(window.location.href);
                url.searchParams.delete("error");
                window.history.replaceState({}, "", url.toString());
            }
        };

        handleCallback();
    }, []);

    // Alternative: Manual Token Input (for MVP/testing/internal apps)
    const setManualToken = async (token: string) => {
        try {
            setIsConnecting(true);
            // Verify token by trying to list users
            const { data, error } = await supabase.functions.invoke("list-slack-users", {
                body: { provider_token: token }
            });

            if (error || !data.success) {
                throw new Error("Token invalide ou permissions insuffisantes");
            }

            await storeIntegrationCredential("slack", token);

            setHasToken(true);
            emitIntegrationConnectionChanged("slack");
            setSlackUsers(data.users || []);
            if (data.workspaceName) {
                setWorkspaceInfo({
                    name: data.workspaceName,
                    totalMembers: data.meta?.total || 0,
                    admins: data.meta?.admins || 0
                });
            }
            return { success: true };
        } catch (err: any) {
            setError(err.message);
            return { success: false, error: err.message };
        } finally {
            setIsConnecting(false);
        }
    };

    const disconnectSlack = async () => {
        setIsDisconnecting(true);
        try {
            await deleteIntegrationCredential("slack");
            setHasToken(false);
            setSlackUsers([]);
            setWorkspaceInfo(null);
            emitIntegrationConnectionChanged("slack");
            return { success: true };
        } catch (err: any) {
            return { success: false, error: err.message };
        } finally {
            setIsDisconnecting(false);
        }
    };

    const fetchSlackUsers = async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        setIsLoadingUsers(true);
        setError(null);

        try {
            const { data, error: fnError } = await supabase.functions.invoke("list-slack-users", {
                body: {},
            });

            if (fnError) throw fnError;
            if (data.error) throw new Error(data.error);

            setSlackUsers(data.users || []);
            if (data.meta) {
                setWorkspaceInfo((current) => ({
                    name: current?.name || "Slack",
                    totalMembers: data.meta.active || data.meta.total || 0,
                    admins: data.meta.admins || 0,
                }));
            }
            return data;
        } catch (err: any) {
            console.error("Error fetching Slack users:", err);
            setError(err.message);
            return { error: err.message };
        } finally {
            setIsLoadingUsers(false);
        }
    };

    const inviteSlackUser = async (email: string, channels?: string[]) => {
        void email;
        void channels;
        return {
            success: false,
            error: "Slack invite requires Enterprise Grid Admin API support and is not connected in Stack-T yet.",
        };
    };

    const deleteSlackUser = async (userId: string) => {
        void userId;
        return {
            success: false,
            error: "Slack removal requires Enterprise Grid Admin API support and is not connected in Stack-T yet.",
        };
    };

    return {
        isConnecting,
        isLoadingUsers,
        isDisconnecting,
        isInvitingUser,
        isDeletingUser,
        slackUsers,
        workspaceInfo,
        error,
        hasToken,
        connectSlack,
        setManualToken,
        disconnectSlack,
        fetchSlackUsers,
        inviteSlackUser,
        deleteSlackUser
    };
}
